import type {
  AccountingAccountType,
  AccountingOwnerType,
} from "@bikalpo-project/db/accounting";
import { ensureDefaultFinancePaymentAccounts } from "@bikalpo-project/db/accounting-seed";
import {
  financeAccount,
  financePaymentAccount,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { normalizeAccountName, pickOwnerCopy } from "./finance-account-groups";
import {
  assertReceivesMoney,
  paymentAccountChoices,
} from "./finance-account-tree";

type Database = typeof import("@bikalpo-project/db")["db"];
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type FinanceClient = Database | Transaction;

type FinanceAccountRow = typeof financeAccount.$inferSelect;
type Owner = { ownerId: string; ownerType: AccountingOwnerType };

/**
 * The owner's existing copy of an account, looked up by type and name in any
 * category, so a flow never opens a second account with the same name.
 */
export async function findOwnerAccountCopy(
  client: FinanceClient,
  input: Owner & { accountType: AccountingAccountType; name: string },
) {
  const rows = await client.query.financeAccount.findMany({
    where: and(
      eq(financeAccount.accountType, input.accountType),
      sql`lower(trim(${financeAccount.name})) = ${input.name.trim().toLowerCase()}`,
      or(
        and(isNull(financeAccount.ownerId), isNull(financeAccount.ownerType)),
        and(
          eq(financeAccount.ownerId, input.ownerId),
          eq(financeAccount.ownerType, input.ownerType),
        ),
      ),
    ),
  });
  return pickOwnerCopy(
    rows.filter((row) => row.ownerId !== null),
    rows.filter((row) => row.ownerId === null).map((row) => row.code),
  );
}

/**
 * Accounts to post to, by default account code.
 *
 * Cash and bank codes give the shared default account: the owner's balance is
 * on their payment account. Every other code gives the owner's own copy, which
 * holds their balance; it is opened once, only if they have none by that name.
 */
export async function resolveOwnerPostingAccounts(
  client: FinanceClient,
  input: Owner & { accountCodes: string[] },
) {
  const loadShared = () =>
    client.query.financeAccount.findMany({
      where: and(
        isNull(financeAccount.ownerId),
        isNull(financeAccount.ownerType),
        inArray(financeAccount.code, input.accountCodes),
      ),
    });
  const loadOwned = () =>
    client.query.financeAccount.findMany({
      where: and(
        eq(financeAccount.ownerId, input.ownerId),
        eq(financeAccount.ownerType, input.ownerType),
      ),
    });

  let shared = await loadShared();
  if (shared.length < new Set(input.accountCodes).size) {
    const { ensureDefaultFinanceAccounts } = await import(
      "@bikalpo-project/db/accounting-seed"
    );
    await ensureDefaultFinanceAccounts(client as Database);
    shared = await loadShared();
  }
  const sharedByCode = new Map(shared.map((row) => [row.code, row]));
  const owned = await loadOwned();
  const resolved = new Map<string, FinanceAccountRow>();

  for (const code of new Set(input.accountCodes)) {
    const template = sharedByCode.get(code);
    if (!template) throw new Error(`Finance account ${code} is not configured`);
    if (template.isPaymentAccount) {
      resolved.set(code, template);
      continue;
    }

    const copy = pickOwnerCopy(
      owned.filter(
        (row) =>
          row.code === code ||
          (row.accountType === template.accountType &&
            normalizeAccountName(row.name) ===
              normalizeAccountName(template.name)),
      ),
      [code],
    );
    if (copy) {
      resolved.set(code, copy);
      continue;
    }

    await client
      .insert(financeAccount)
      .values({
        accountType: template.accountType,
        balanceSheetLine: template.balanceSheetLine,
        categoryId: template.categoryId,
        code,
        currentBalance: "0.00",
        description: template.description,
        isActive: true,
        isPaymentAccount: false,
        isSystem: false,
        name: template.name,
        normalBalance: template.normalBalance,
        openingBalance: "0.00",
        ownerId: input.ownerId,
        ownerType: input.ownerType,
        parentAccountId: template.parentAccountId,
        profitAndLossLine: template.profitAndLossLine,
        sortOrder: template.sortOrder,
      })
      .onConflictDoNothing({
        target: [
          financeAccount.ownerId,
          financeAccount.ownerType,
          financeAccount.code,
        ],
      });
    const created = (await loadOwned()).find((row) => row.code === code);
    if (!created) throw new Error(`Could not create finance account ${code}`);
    resolved.set(code, created);
  }

  return resolved;
}

export type PosPaymentMethod = "bank" | "cash" | "online";

/** Where each POS payment method's money goes (client 2026-12-21, item 23). */
export const POS_PAYMENT_ACCOUNTS = {
  cash: { code: "1001-cash-on-hand", type: "cash" },
  bank: { code: "1002-bank-account", type: "bank" },
  online: { code: "1010-online-banking", type: "mobile_banking" },
} as const satisfies Record<
  PosPaymentMethod,
  { code: string; type: "bank" | "cash" | "mobile_banking" }
>;

/**
 * The owner's Cash on Hand, Bank Account or Mobile Banking for a POS payment
 * method. Opened on first use, linked to the shared default account.
 */
export async function ensurePosPaymentAccount(
  client: FinanceClient,
  input: Owner & { method: PosPaymentMethod },
) {
  const { code, type } = POS_PAYMENT_ACCOUNTS[input.method];
  const load = () =>
    client.query.financePaymentAccount.findFirst({
      where: and(
        eq(financePaymentAccount.code, code),
        eq(financePaymentAccount.ownerId, input.ownerId),
        eq(financePaymentAccount.ownerType, input.ownerType),
      ),
    });
  const existing = await load();
  if (existing) return existing;

  const accounts = await resolveOwnerPostingAccounts(client, {
    accountCodes: [code],
    ownerId: input.ownerId,
    ownerType: input.ownerType,
  });
  const account = accounts.get(code);
  if (!account) throw new Error(`Finance account ${code} is not configured`);

  await client
    .insert(financePaymentAccount)
    .values({
      code,
      currentBalance: "0.00",
      financeAccountId: account.id,
      isActive: true,
      isDefault: input.method === "cash",
      name: account.name,
      openingBalance: "0.00",
      ownerId: input.ownerId,
      ownerType: input.ownerType,
      providerName: type === "cash" ? null : account.name,
      type,
    })
    .onConflictDoNothing({
      target: [
        financePaymentAccount.ownerId,
        financePaymentAccount.ownerType,
        financePaymentAccount.code,
      ],
    });
  const created = await load();
  if (!created) throw new Error(`Could not open payment account ${code}`);
  return created;
}

/**
 * The account that was chosen for a payment: the owner's own, active, and of
 * the kind the method says. Without a choice it is Cash on Hand or the total
 * of the banks or mobile banking.
 */
export async function resolveMoneyAccount(
  client: FinanceClient,
  input: Owner & {
    /** Money coming in needs one bank or mobile account, not their total. */
    incoming?: boolean;
    method: PosPaymentMethod;
    paymentAccountId?: number | null;
  },
) {
  if (!input.paymentAccountId) return ensurePosPaymentAccount(client, input);
  const account = await client.query.financePaymentAccount.findFirst({
    where: and(
      eq(financePaymentAccount.id, input.paymentAccountId),
      eq(financePaymentAccount.ownerId, input.ownerId),
      eq(financePaymentAccount.ownerType, input.ownerType),
      eq(financePaymentAccount.isActive, true),
    ),
  });
  if (!account || account.type !== POS_PAYMENT_ACCOUNTS[input.method].type) {
    throw new Error("Pick an active account for this payment method");
  }
  if (input.incoming) assertReceivesMoney(account);
  return account;
}

/**
 * The accounts a POS sale can be paid into: cash, each bank and each mobile
 * banking account, the ones in use first (client's Finance.pdf part 6).
 */
export async function posPaymentAccounts(
  client: FinanceClient,
  ownerId: string,
  ownerType: AccountingOwnerType,
) {
  await ensureDefaultFinancePaymentAccounts({ ownerId, ownerType });
  const rows = await client.query.financePaymentAccount.findMany({
    where: and(
      eq(financePaymentAccount.ownerId, ownerId),
      eq(financePaymentAccount.ownerType, ownerType),
      eq(financePaymentAccount.isActive, true),
    ),
    with: { financeAccount: { columns: { sortOrder: true } } },
  });
  return paymentAccountChoices(rows)
    .filter((row) => !row.isParent)
    .map((row) => ({
      id: Number(row.id),
      isDefault: row.isDefault,
      isUsed: row.isUsed,
      method: row.type === "mobile_banking" ? ("online" as const) : row.type,
      name: row.name,
    }));
}
