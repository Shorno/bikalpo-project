import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { ACCOUNTING_OWNER_TYPES, type AccountingOwnerType } from "./accounting";
import {
  assertDefaultFinanceSeeds,
  BANK_PARENT_CODE,
  DEFAULT_FINANCE_ACCOUNT_SEEDS,
  DEFAULT_FINANCE_CATEGORY_SEEDS,
  type DefaultFinanceAccountSeed,
  FORMER_ACCOUNT_NAMES,
  MOBILE_BANKING_PARENT_CODE,
} from "./accounting-defaults";
import { db } from "./index";
import {
  financeAccount,
  financeCategory,
  financePaymentAccount,
} from "./schema";

export type AccountingSeedDatabase = typeof db;

export type SeededFinanceCategoryResult = {
  created: number;
  idsByCode: Map<string, number>;
  skipped: number;
};

export type SeededFinanceAccountResult = {
  categories: SeededFinanceCategoryResult;
  created: number;
  idsByCode: Map<string, number>;
  skipped: number;
};

export type SeededFinancePaymentAccountResult = {
  accounts: SeededFinanceAccountResult;
  created: number;
  idsByCode: Map<string, number>;
  skipped: number;
};

export type SeedFinancePaymentAccountInput = {
  database?: AccountingSeedDatabase;
  ownerId: string;
  ownerType: AccountingOwnerType;
};

let defaultFinanceAccountsPromise: Promise<SeededFinanceAccountResult> | null =
  null;
const defaultFinancePaymentAccountsPromises = new Map<
  string,
  Promise<SeededFinancePaymentAccountResult>
>();

function resolvePaymentAccountType(seed: DefaultFinanceAccountSeed) {
  const parent = seed.parentCode ?? seed.code;
  if (parent === MOBILE_BANKING_PARENT_CODE) return "mobile_banking" as const;
  return parent === BANK_PARENT_CODE ? ("bank" as const) : ("cash" as const);
}

/** The bank or mobile banking service; none for cash and the two totals. */
function resolvePaymentAccountProvider(seed: DefaultFinanceAccountSeed) {
  return seed.parentCode ? seed.name.replace(/\s+Merchant$/i, "") : null;
}

/** The columns of `values` that differ from the row, or null when none do. */
function changedValues<T extends Record<string, unknown>>(
  row: Record<string, unknown>,
  values: T,
): Partial<T> | null {
  const changed = Object.entries(values).filter(
    ([key, value]) => row[key] !== value,
  );
  return changed.length > 0
    ? (Object.fromEntries(changed) as Partial<T>)
    : null;
}

function isAccountingOwnerType(value: string): value is AccountingOwnerType {
  return ACCOUNTING_OWNER_TYPES.includes(value as AccountingOwnerType);
}

function shouldRunCli() {
  const entryPoint = process.argv[1];

  if (!entryPoint) {
    return false;
  }

  return import.meta.url === pathToFileURL(resolve(entryPoint)).href;
}

export async function ensureDefaultFinanceCategories(
  database: AccountingSeedDatabase = db,
): Promise<SeededFinanceCategoryResult> {
  assertDefaultFinanceSeeds();

  const existing = await database
    .select()
    .from(financeCategory)
    .where(
      and(isNull(financeCategory.ownerId), isNull(financeCategory.ownerType)),
    );
  const byCode = new Map(existing.map((row) => [row.code, row]));
  const idsByCode = new Map<string, number>();
  let skipped = 0;
  const missing = [];

  for (const seed of DEFAULT_FINANCE_CATEGORY_SEEDS) {
    const row = byCode.get(seed.code);
    const values = {
      accountType: seed.accountType,
      description: seed.description,
      isActive: true,
      isSystem: true,
      name: seed.name,
      sortOrder: seed.sortOrder,
    };
    if (!row) {
      missing.push({
        ...values,
        code: seed.code,
        ownerId: null,
        ownerType: null,
      });
      continue;
    }
    const changed = changedValues(row, values);
    if (changed) {
      await database
        .update(financeCategory)
        .set(changed)
        .where(eq(financeCategory.id, row.id));
    }
    idsByCode.set(seed.code, row.id);
    skipped += 1;
  }

  if (missing.length > 0) {
    const created = await database
      .insert(financeCategory)
      .values(missing)
      .returning({ code: financeCategory.code, id: financeCategory.id });
    for (const row of created) idsByCode.set(row.code, row.id);
  }

  // Off the client's list: kept for the accounts under it, not offered.
  const dropped = existing.filter(
    (row) => row.isSystem && row.isActive && !idsByCode.has(row.code),
  );
  if (dropped.length > 0) {
    await database
      .update(financeCategory)
      .set({ isActive: false })
      .where(
        inArray(
          financeCategory.id,
          dropped.map((row) => row.id),
        ),
      );
  }

  return { created: missing.length, idsByCode, skipped };
}

async function runAccountingSeedCli() {
  const ownerId = process.env.ACCOUNTING_SEED_OWNER_ID;
  const ownerType = process.env.ACCOUNTING_SEED_OWNER_TYPE ?? "shop";

  if (!isAccountingOwnerType(ownerType)) {
    throw new Error(
      `ACCOUNTING_SEED_OWNER_TYPE must be one of: ${ACCOUNTING_OWNER_TYPES.join(
        ", ",
      )}`,
    );
  }

  if (ownerId) {
    const paymentAccounts = await ensureDefaultFinancePaymentAccounts({
      ownerId,
      ownerType,
    });

    console.log(
      `Seeded finance categories: ${paymentAccounts.accounts.categories.created} created, ${paymentAccounts.accounts.categories.skipped} skipped`,
    );
    console.log(
      `Seeded finance accounts: ${paymentAccounts.accounts.created} created, ${paymentAccounts.accounts.skipped} skipped`,
    );
    console.log(
      `Seeded finance payment accounts: ${paymentAccounts.created} created, ${paymentAccounts.skipped} skipped`,
    );
    return;
  }

  const accounts = await ensureDefaultFinanceAccounts();

  console.log(
    `Seeded finance categories: ${accounts.categories.created} created, ${accounts.categories.skipped} skipped`,
  );
  console.log(
    `Seeded finance accounts: ${accounts.created} created, ${accounts.skipped} skipped`,
  );
  console.log(
    "Set ACCOUNTING_SEED_OWNER_ID to also seed owner payment accounts.",
  );
}

if (shouldRunCli()) {
  runAccountingSeedCli().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}

export async function ensureDefaultFinancePaymentAccounts({
  database = db,
  ownerId,
  ownerType,
}: SeedFinancePaymentAccountInput): Promise<SeededFinancePaymentAccountResult> {
  if (database === db) {
    const cacheKey = `${ownerType}:${ownerId}`;
    const cached = defaultFinancePaymentAccountsPromises.get(cacheKey);

    if (cached) {
      return cached;
    }

    const promise = ensureDefaultFinancePaymentAccountsUncached({
      database,
      ownerId,
      ownerType,
    }).catch((error: unknown) => {
      defaultFinancePaymentAccountsPromises.delete(cacheKey);
      throw error;
    });

    defaultFinancePaymentAccountsPromises.set(cacheKey, promise);
    return promise;
  }

  return ensureDefaultFinancePaymentAccountsUncached({
    database,
    ownerId,
    ownerType,
  });
}

async function ensureDefaultFinancePaymentAccountsUncached({
  database = db,
  ownerId,
  ownerType,
}: SeedFinancePaymentAccountInput): Promise<SeededFinancePaymentAccountResult> {
  const accounts = await ensureDefaultFinanceAccounts(database);
  const existing = await database
    .select()
    .from(financePaymentAccount)
    .where(
      and(
        eq(financePaymentAccount.ownerId, ownerId),
        eq(financePaymentAccount.ownerType, ownerType),
      ),
    );
  const byCode = new Map(existing.map((row) => [row.code, row]));
  const idsByCode = new Map<string, number>();
  let skipped = 0;
  const missing = [];

  for (const seed of DEFAULT_FINANCE_ACCOUNT_SEEDS) {
    if (!seed.isPaymentAccount) continue;
    const row = byCode.get(seed.code);
    const isDefault = seed.code === "1001-cash-on-hand";
    const type = resolvePaymentAccountType(seed);

    if (row) {
      const changed = changedValues(row, {
        isDefault,
        // A name the owner gave it stays.
        name:
          row.name === FORMER_ACCOUNT_NAMES[seed.code] ? seed.name : row.name,
        type,
      });
      if (changed) {
        await database
          .update(financePaymentAccount)
          .set(changed)
          .where(eq(financePaymentAccount.id, row.id));
      }
      idsByCode.set(seed.code, row.id);
      skipped += 1;
      continue;
    }

    const financeAccountId = accounts.idsByCode.get(seed.code);
    if (!financeAccountId) {
      throw new Error(`Missing finance account ${seed.code}`);
    }
    missing.push({
      code: seed.code,
      currentBalance: seed.openingBalance,
      financeAccountId,
      isActive: true,
      isDefault,
      name: seed.name,
      openingBalance: seed.openingBalance,
      ownerId,
      ownerType,
      providerName: resolvePaymentAccountProvider(seed),
      type,
    });
  }

  if (missing.length > 0) {
    const created = await database
      .insert(financePaymentAccount)
      .values(missing)
      // Two requests of the same owner can get here together.
      .onConflictDoNothing({
        target: [
          financePaymentAccount.ownerId,
          financePaymentAccount.ownerType,
          financePaymentAccount.code,
        ],
      })
      .returning({
        code: financePaymentAccount.code,
        id: financePaymentAccount.id,
      });
    for (const row of created) idsByCode.set(row.code, row.id);
    if (created.length < missing.length) {
      const all = await database
        .select({
          code: financePaymentAccount.code,
          id: financePaymentAccount.id,
        })
        .from(financePaymentAccount)
        .where(
          and(
            eq(financePaymentAccount.ownerId, ownerId),
            eq(financePaymentAccount.ownerType, ownerType),
          ),
        );
      for (const row of all) idsByCode.set(row.code, row.id);
    }
  }

  return { accounts, created: missing.length, idsByCode, skipped };
}

export async function ensureDefaultFinanceAccounts(
  database: AccountingSeedDatabase = db,
): Promise<SeededFinanceAccountResult> {
  if (database === db) {
    if (defaultFinanceAccountsPromise) {
      return defaultFinanceAccountsPromise;
    }

    defaultFinanceAccountsPromise = ensureDefaultFinanceAccountsUncached(
      database,
    ).catch((error: unknown) => {
      defaultFinanceAccountsPromise = null;
      throw error;
    });

    return defaultFinanceAccountsPromise;
  }

  return ensureDefaultFinanceAccountsUncached(database);
}

async function ensureDefaultFinanceAccountsUncached(
  database: AccountingSeedDatabase = db,
): Promise<SeededFinanceAccountResult> {
  const categories = await ensureDefaultFinanceCategories(database);
  const existing = await database
    .select()
    .from(financeAccount)
    .where(
      and(isNull(financeAccount.ownerId), isNull(financeAccount.ownerType)),
    );
  const byCode = new Map(existing.map((row) => [row.code, row]));
  const idsByCode = new Map<string, number>();
  let created = 0;
  let skipped = 0;

  const save = async (seeds: DefaultFinanceAccountSeed[]) => {
    const missing = [];
    for (const seed of seeds) {
      const categoryId = categories.idsByCode.get(seed.categoryCode);
      if (!categoryId) {
        throw new Error(
          `Missing category ${seed.categoryCode} for finance account ${seed.code}`,
        );
      }
      const values = {
        accountType: seed.accountType,
        balanceSheetLine: seed.balanceSheetLine ?? null,
        categoryId,
        description: seed.description,
        isActive: seed.isListed,
        isPaymentAccount: seed.isPaymentAccount,
        isSystem: true,
        name: seed.name,
        normalBalance: seed.normalBalance,
        parentAccountId: seed.parentCode
          ? (idsByCode.get(seed.parentCode) ?? null)
          : null,
        profitAndLossLine: seed.profitAndLossLine ?? null,
        sortOrder: seed.sortOrder,
      };
      const row = byCode.get(seed.code);
      if (!row) {
        missing.push({
          ...values,
          code: seed.code,
          currentBalance: seed.openingBalance,
          openingBalance: seed.openingBalance,
          ownerId: null,
          ownerType: null,
        });
        continue;
      }
      const changed = changedValues(row, values);
      if (changed) {
        await database
          .update(financeAccount)
          .set(changed)
          .where(eq(financeAccount.id, row.id));
      }
      idsByCode.set(seed.code, row.id);
      skipped += 1;
    }
    if (missing.length === 0) return;
    const rows = await database
      .insert(financeAccount)
      .values(missing)
      .returning({ code: financeAccount.code, id: financeAccount.id });
    for (const row of rows) idsByCode.set(row.code, row.id);
    created += rows.length;
  };

  // The parents first, so the banks under them can point at them.
  await save(DEFAULT_FINANCE_ACCOUNT_SEEDS.filter((seed) => !seed.parentCode));
  await save(DEFAULT_FINANCE_ACCOUNT_SEEDS.filter((seed) => seed.parentCode));

  // Off the client's list: an owner with entries on one has their own copy,
  // which stays (user, 2026-12-24).
  const dropped = existing.filter(
    (row) => row.isSystem && row.isActive && !idsByCode.has(row.code),
  );
  if (dropped.length > 0) {
    await database
      .update(financeAccount)
      .set({ isActive: false })
      .where(
        inArray(
          financeAccount.id,
          dropped.map((row) => row.id),
        ),
      );
  }

  // Owners' copies of a renamed default follow its new name.
  for (const [code, former] of Object.entries(FORMER_ACCOUNT_NAMES)) {
    const seed = DEFAULT_FINANCE_ACCOUNT_SEEDS.find((row) => row.code === code);
    if (!seed) continue;
    await database
      .update(financeAccount)
      .set({ name: seed.name })
      .where(
        and(
          eq(financeAccount.accountType, seed.accountType),
          eq(financeAccount.name, former),
          isNotNull(financeAccount.ownerId),
        ),
      );
  }

  return { categories, created, idsByCode, skipped };
}
