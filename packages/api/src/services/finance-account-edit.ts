import type {
  AccountingAccountType,
  AccountingNormalBalance,
  AccountingOwnerType,
  BalanceSheetLine,
  ProfitAndLossLine,
} from "@bikalpo-project/db/accounting";
import {
  BANK_PARENT_CODE,
  MOBILE_BANKING_PARENT_CODE,
} from "@bikalpo-project/db/accounting-defaults";
import {
  financeAccount,
  financePaymentAccount,
  financialLedger,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";

import {
  type AccountGroup,
  groupFinanceAccounts,
  normalizeAccountName,
  renameInDescription,
} from "./finance-account-groups";
import {
  type AccountNode,
  accountEdit,
  accountTree,
  heldPayments,
  isMoneyParent,
  listedAccounts,
} from "./finance-account-tree";
import type { FinanceClient } from "./owner-finance-accounts";

type FinanceAccountRow = typeof financeAccount.$inferSelect;
type PaymentRow = typeof financePaymentAccount.$inferSelect;
type Owner = { ownerId: string; ownerType: AccountingOwnerType };
type Group = AccountGroup<FinanceAccountRow, PaymentRow>;
export type OwnerAccountNode = AccountNode<Group>;

export class AccountChangeError extends Error {
  constructor(
    readonly code: "BAD_REQUEST" | "CONFLICT" | "NOT_FOUND",
    message: string,
  ) {
    super(message);
  }
}

const refuse = (message: string) => {
  throw new AccountChangeError("BAD_REQUEST", message);
};

/** Every account of a business, each one right after its parent. */
export async function loadOwnerAccounts(
  client: FinanceClient,
  owner: Owner,
): Promise<OwnerAccountNode[]> {
  const [accounts, payments] = await Promise.all([
    client.query.financeAccount.findMany({
      where: or(
        and(isNull(financeAccount.ownerId), isNull(financeAccount.ownerType)),
        and(
          eq(financeAccount.ownerId, owner.ownerId),
          eq(financeAccount.ownerType, owner.ownerType),
        ),
      ),
    }),
    client.query.financePaymentAccount.findMany({
      where: and(
        eq(financePaymentAccount.ownerId, owner.ownerId),
        eq(financePaymentAccount.ownerType, owner.ownerType),
      ),
    }),
  ]);
  const listed = listedAccounts(accounts);
  return accountTree<FinanceAccountRow, PaymentRow, Group>(
    groupFinanceAccounts(listed, heldPayments(payments, listed)),
  );
}

/** What can be changed on an account now. */
export function editOf(node: OwnerAccountNode) {
  return accountEdit({
    accountType: node.group.primary.accountType,
    balance: node.total,
    codes: node.group.codes,
  });
}

type AccountValues = {
  accountType: AccountingAccountType;
  balanceSheetLine: BalanceSheetLine | null;
  categoryId: number;
  description: string;
  /** "cash" for the Cash category, "bank" for Cash and Bank, else null. */
  money: "bank" | "cash" | null;
  name: string;
  normalBalance: AccountingNormalBalance;
  parentAccountId: number | null;
  profitAndLossLine: ProfitAndLossLine | null;
};

/** The parent asked for, checked; banks go under Bank Account by default. */
function findParent(
  nodes: OwnerAccountNode[],
  values: AccountValues,
  self: OwnerAccountNode | null,
): Group | null {
  if (values.money === "cash") return null;
  const parent = nodes.find((node) =>
    values.parentAccountId === null
      ? values.money === "bank" && node.group.primary.code === BANK_PARENT_CODE
      : node.group.memberIds.includes(values.parentAccountId),
  );
  if (!parent) {
    if (values.parentAccountId !== null)
      refuse("Choose a valid parent account");
    return null;
  }

  const isMoney = isMoneyParent(parent.group.primary);
  if (values.money === "bank" && !isMoney) {
    refuse("Put it under Bank Account or Mobile Banking (MFS)");
  }
  if (values.money === null && isMoney) {
    refuse("Only Cash and Bank accounts can be under this one");
  }
  if (
    parent === self ||
    parent.parent !== null ||
    parent.group.primary.accountType !== values.accountType
  ) {
    refuse("Choose a main account of the same type as the parent");
  }
  if (self && self.children.length > 0) {
    refuse(`${self.group.name} has accounts under it, so it can't move`);
  }
  return parent.group;
}

function paymentType(parent: Group | null) {
  if (!parent) return "cash" as const;
  return parent.primary.code === MOBILE_BANKING_PARENT_CODE
    ? ("mobile_banking" as const)
    : ("bank" as const);
}

function assertNewName(
  nodes: OwnerAccountNode[],
  values: Pick<AccountValues, "accountType" | "name">,
  self: OwnerAccountNode,
) {
  const taken = nodes.some(
    (node) =>
      node !== self &&
      node.group.primary.accountType === values.accountType &&
      normalizeAccountName(node.group.name) ===
        normalizeAccountName(values.name),
  );
  if (taken) {
    throw new AccountChangeError(
      "CONFLICT",
      `There is already an account named ${values.name}`,
    );
  }
}

/**
 * Changes an account for one business, within what its balance allows. A
 * default account is shared, so the change goes on the owner's own copy; the
 * name of a cash or bank account goes on their payment account.
 */
export async function changeOwnerAccount(
  tx: FinanceClient,
  owner: Owner,
  accountId: number,
  values: AccountValues,
) {
  const nodes = await loadOwnerAccounts(tx, owner);
  const node = nodes.find((row) => row.group.memberIds.includes(accountId));
  if (!node) {
    throw new AccountChangeError("NOT_FOUND", "Finance account not found");
  }
  const { group } = node;
  const { primary } = group;
  const allowed = editOf(node);
  const isZero = Math.abs(node.total) < 0.005;
  const wantsName = values.name !== group.name;
  const wantsType = values.accountType !== primary.accountType;

  if (wantsName && !allowed.name) {
    refuse(
      `${group.name} has a balance. An income, cost or expense account can be changed only at 0.`,
    );
  }
  if (wantsType && !allowed.type) {
    refuse(
      isZero
        ? `Sales, purchases or payments are recorded on ${group.name}, so its type can't change.`
        : `${group.name} has a balance, so only its name can change.`,
    );
  }
  const keepsPlace =
    !wantsType &&
    values.categoryId === primary.categoryId &&
    (values.parentAccountId === null
      ? node.parent === null
      : Boolean(node.parent?.memberIds.includes(values.parentAccountId)));
  const wantsDetails =
    !keepsPlace || values.description !== (primary.description ?? "");
  if (wantsDetails && !allowed.details) {
    refuse(
      isZero
        ? `Only the name of ${group.name} can change.`
        : `${group.name} has a balance, so only its name can change.`,
    );
  }
  if (wantsName || wantsType) assertNewName(nodes, values, node);
  if (!wantsName && !wantsDetails) return;

  const now = new Date();
  if (wantsName) await renameInEntries(tx, owner, group.name, values.name);
  const paymentIds = group.payments.map((row) => row.id);
  const ownedOnly = and(
    inArray(financeAccount.id, group.memberIds),
    eq(financeAccount.ownerId, owner.ownerId),
    eq(financeAccount.ownerType, owner.ownerType),
  );

  // A new name for a cash or bank account needs no copy of the shared one.
  if (!wantsDetails && paymentIds.length > 0) {
    await tx
      .update(financePaymentAccount)
      .set({ name: values.name, updatedAt: now })
      .where(inArray(financePaymentAccount.id, paymentIds));
    await tx
      .update(financeAccount)
      .set({ name: values.name, updatedAt: now })
      .where(ownedOnly);
    return;
  }

  const [shared] = await tx
    .select()
    .from(financeAccount)
    .where(
      and(
        inArray(financeAccount.id, group.memberIds),
        isNull(financeAccount.ownerId),
      ),
    )
    .limit(1);
  let target = primary.ownerId === null ? null : primary;
  if (!target && shared) {
    const { createdAt: _made, id: _id, updatedAt: _changed, ...copy } = shared;
    const [created] = await tx
      .insert(financeAccount)
      .values({
        ...copy,
        currentBalance: "0.00",
        isActive: true,
        isSystem: false,
        openingBalance: "0.00",
        ownerId: owner.ownerId,
        ownerType: owner.ownerType,
      })
      .returning();
    target = created ?? null;
  }
  if (!target) throw new Error("Could not open the account for this business");

  // The shared account's code is what keeps the two together after a rename.
  const [linked] = shared
    ? await tx
        .select({ id: financeAccount.id })
        .from(financeAccount)
        .where(
          and(
            eq(financeAccount.code, shared.code),
            eq(financeAccount.ownerId, owner.ownerId),
            eq(financeAccount.ownerType, owner.ownerType),
          ),
        )
        .limit(1)
    : [];
  await tx
    .update(financeAccount)
    .set({ name: values.name, updatedAt: now })
    .where(ownedOnly);

  const parent = wantsDetails
    ? keepsPlace
      ? node.parent
      : findParent(nodes, values, node)
    : null;
  await tx
    .update(financeAccount)
    .set({
      name: values.name,
      ...(shared && !linked ? { code: shared.code } : {}),
      ...(wantsDetails
        ? {
            accountType: values.accountType,
            balanceSheetLine: values.balanceSheetLine,
            categoryId: values.categoryId,
            description: values.description || null,
            isPaymentAccount: values.money !== null,
            normalBalance: values.normalBalance,
            parentAccountId: parent?.primary.id ?? null,
            profitAndLossLine: values.profitAndLossLine,
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(financeAccount.id, target.id));
  if (!wantsDetails) return;

  // It is at zero here, so no money moves along.
  const isMoney = values.money !== null;
  if (paymentIds.length > 0) {
    await tx
      .update(financePaymentAccount)
      .set({
        financeAccountId: target.id,
        isActive: isMoney,
        name: values.name,
        ...(isMoney ? { type: paymentType(parent) } : {}),
        updatedAt: now,
      })
      .where(inArray(financePaymentAccount.id, paymentIds));
  } else if (isMoney) {
    await openPaymentAccount(tx, owner, target, "0.00", parent);
  }
}

/** Older entries name their account in the text; they follow the new name. */
async function renameInEntries(
  tx: FinanceClient,
  owner: Owner,
  from: string,
  to: string,
) {
  const rows = await tx
    .select({
      description: financialLedger.description,
      id: financialLedger.id,
    })
    .from(financialLedger)
    .where(
      and(
        eq(financialLedger.ownerId, owner.ownerId),
        eq(financialLedger.ownerType, owner.ownerType),
        sql`position(lower(${from}) in lower(${financialLedger.description})) > 0`,
      ),
    );
  for (const row of rows) {
    const description = renameInDescription(row.description ?? "", from, to);
    if (description === row.description) continue;
    await tx
      .update(financialLedger)
      .set({ description })
      .where(eq(financialLedger.id, row.id));
  }
}

/** Opens an account of the business's own, or finds the one with that name. */
export async function addOwnerAccount(
  tx: FinanceClient,
  owner: Owner,
  values: AccountValues & { openingBalance: number },
) {
  const nodes = await loadOwnerAccounts(tx, owner);
  // The same name is the same account, whatever its category (item 21).
  const existing = nodes.find(
    (node) =>
      node.group.primary.accountType === values.accountType &&
      normalizeAccountName(node.group.name) ===
        normalizeAccountName(values.name),
  );
  if (existing) {
    return { created: false, id: existing.group.primary.id };
  }

  const parent = findParent(nodes, values, null);
  const openingBalance = values.openingBalance.toFixed(2);
  const base = `${values.accountType}-${values.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)}`;
  const [created] = await tx
    .insert(financeAccount)
    .values({
      accountType: values.accountType,
      balanceSheetLine: values.balanceSheetLine,
      categoryId: values.categoryId,
      code: await freeCode(tx, owner, base),
      currentBalance: openingBalance,
      description: values.description || null,
      isActive: true,
      isPaymentAccount: values.money !== null,
      isSystem: false,
      name: values.name,
      normalBalance: values.normalBalance,
      openingBalance,
      ownerId: owner.ownerId,
      ownerType: owner.ownerType,
      parentAccountId: parent?.primary.id ?? null,
      profitAndLossLine: values.profitAndLossLine,
      sortOrder: 900,
    })
    .returning();
  if (!created) throw new Error("Could not create the account");
  if (values.money !== null) {
    await openPaymentAccount(tx, owner, created, openingBalance, parent);
  }
  return { created: true, id: created.id };
}

async function openPaymentAccount(
  tx: FinanceClient,
  owner: Owner,
  account: Pick<FinanceAccountRow, "code" | "id" | "name">,
  balance: string,
  parent: Group | null,
) {
  await tx.insert(financePaymentAccount).values({
    code: `account-${account.id}`,
    currentBalance: balance,
    financeAccountId: account.id,
    isActive: true,
    isDefault: false,
    name: account.name,
    openingBalance: balance,
    ownerId: owner.ownerId,
    ownerType: owner.ownerType,
    type: paymentType(parent),
  });
}

/** `base`, or `base-2`, `base-3`… when this business or a default has it. */
async function freeCode(tx: FinanceClient, owner: Owner, base: string) {
  const rows = await tx
    .select({ code: financeAccount.code })
    .from(financeAccount)
    .where(
      or(
        isNull(financeAccount.ownerId),
        and(
          eq(financeAccount.ownerId, owner.ownerId),
          eq(financeAccount.ownerType, owner.ownerType),
        ),
      ),
    );
  const taken = new Set(rows.map((row) => row.code));
  let code = base;
  for (let next = 2; taken.has(code); next += 1) code = `${base}-${next}`;
  return code;
}
