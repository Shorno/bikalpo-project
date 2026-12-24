import { ACCOUNTING_POSTING_RULES } from "@bikalpo-project/db/accounting";
import {
  BANK_PARENT_CODE,
  FORMER_ACCOUNT_NAMES,
  MOBILE_BANKING_PARENT_CODE,
} from "@bikalpo-project/db/accounting-defaults";

import {
  type AccountGroup,
  type GroupableAccount,
  type GroupablePayment,
  normalizeAccountName,
  uniquePaymentAccounts,
} from "./finance-account-groups";

/**
 * Accounts under a parent (client's Finance.pdf parts 4 and 6, 2026-12-24).
 *
 * "Bank Account" and "Mobile Banking (MFS)" are only totals: money goes to one
 * bank or mobile account under them, and the parent shows the sum. Money that
 * was recorded before, or without saying which bank, stays on the parent as
 * its own part of that sum until it is moved to a bank.
 */

/** The two accounts that only add up the ones under them. */
const MONEY_PARENTS = new Set<string>([
  BANK_PARENT_CODE,
  MOBILE_BANKING_PARENT_CODE,
]);

export function isMoneyParent(account: { code: string }) {
  return MONEY_PARENTS.has(account.code);
}

/**
 * Money can't come in on a parent: it belongs to one of the accounts under it.
 * Taking out what is still on the parent itself stays possible.
 */
export function assertReceivesMoney(account: { code: string; name: string }) {
  if (!isMoneyParent(account)) return;
  throw new Error(
    account.code === BANK_PARENT_CODE
      ? "Choose which bank the money is in"
      : "Choose which mobile banking account the money is in",
  );
}

/** Leaves out shared accounts that are no longer on the client's list. */
export function listedAccounts<
  T extends { isActive: boolean; ownerId: string | null },
>(accounts: T[]) {
  return accounts.filter((row) => row.isActive || row.ownerId !== null);
}

export type AccountNode<TGroup> = {
  children: TGroup[];
  group: TGroup;
  parent: TGroup | null;
  /** Its own balance and that of every account under it. */
  total: number;
};

/** Puts every account right after its parent, with the parents' totals. */
export function accountTree<
  TAccount extends GroupableAccount & { parentAccountId: number | null },
  TPayment extends GroupablePayment,
  TGroup extends AccountGroup<TAccount, TPayment>,
>(groups: TGroup[]): Array<AccountNode<TGroup>> {
  const groupById = new Map(
    groups.flatMap((group) =>
      group.memberIds.map((id) => [id, group] as const),
    ),
  );
  const parentOf = (group: TGroup) => {
    const id = group.primary.parentAccountId;
    const parent = id === null ? undefined : groupById.get(id);
    return parent && parent !== group ? parent : null;
  };
  const childrenOf = new Map<TGroup, TGroup[]>();
  for (const group of groups) {
    const parent = parentOf(group);
    if (!parent) continue;
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), group]);
  }

  const node = (group: TGroup, parent: TGroup | null): AccountNode<TGroup> => {
    const children = childrenOf.get(group) ?? [];
    return {
      children,
      group,
      parent,
      total: children.reduce((sum, row) => sum + row.balance, group.balance),
    };
  };
  return groups
    .filter((group) => !parentOf(group))
    .flatMap((group) => [
      node(group, null),
      ...(childrenOf.get(group) ?? []).map((child) => node(child, group)),
    ]);
}

/** What an owner can change on an account. The balance is never one of them. */
export type AccountEdit = {
  /** Category, parent and note. */
  details: boolean;
  name: boolean;
  type: boolean;
};

// Sales, purchases, payments and Close Day are recorded on these by the app,
// so they have to stay the kind of account they are.
const POSTED_CODES = new Set<string>([
  ...Object.values(ACCOUNTING_POSTING_RULES).flatMap((rule) =>
    rule.lines.map((line) => line.accountCode as string),
  ),
  "6801-discrepancy",
  ...MONEY_PARENTS,
]);

/**
 * At zero everything can be changed; with a balance only the name, and only
 * for Asset, Liability and Equity (client's Finance.pdf part 4).
 */
export function accountEdit(account: {
  accountType: string;
  balance: number;
  /** Its own code and, for a business's copy, the default account's. */
  codes: string[];
}): AccountEdit {
  const isZero = Math.abs(account.balance) < 0.005;
  const isPosted = account.codes.some((code) => POSTED_CODES.has(code));
  const isFixedMoney = account.codes.some(
    (code) => MONEY_PARENTS.has(code) || code === "1001-cash-on-hand",
  );
  return {
    details: isZero && !isFixedMoney,
    name:
      isZero || ["asset", "liability", "equity"].includes(account.accountType),
    type: isZero && !isPosted,
  };
}

/** The default account that had this name before the client's list. */
export function formerNameCode(name: string) {
  return Object.keys(FORMER_ACCOUNT_NAMES).find(
    (code) =>
      normalizeAccountName(FORMER_ACCOUNT_NAMES[code] ?? "") ===
      normalizeAccountName(name),
  );
}

/**
 * The cash and bank rows of the balance sheet: each cash account, then one
 * total for the banks and one for mobile banking.
 */
export function moneyTotals(
  payments: Array<{
    code: string;
    currentBalance: string | number;
    isDefault: boolean;
    name: string;
    type: string;
  }>,
) {
  const totalOf = (type: string) =>
    payments
      .filter((row) => row.type === type)
      .reduce((sum, row) => sum + Number(row.currentBalance), 0);
  const nameOf = (code: string, fallback: string) =>
    payments.find((row) => row.code === code)?.name ?? fallback;

  return [
    ...payments
      .filter(
        (row) =>
          row.type === "cash" &&
          (row.isDefault || Number(row.currentBalance) !== 0),
      )
      .map((row) => ({ amount: Number(row.currentBalance), label: row.name })),
    {
      amount: totalOf("bank"),
      label: nameOf(BANK_PARENT_CODE, "Bank Account"),
    },
    {
      amount: totalOf("mobile_banking"),
      label: nameOf(MOBILE_BANKING_PARENT_CODE, "Mobile Banking (MFS)"),
    },
  ];
}

/** Payment accounts that still hold money: not of an account moved elsewhere. */
export function heldPayments<T extends { financeAccountId: number }>(
  payments: T[],
  accounts: Array<{ id: number; isPaymentAccount: boolean }>,
) {
  const other = new Set(
    accounts.filter((row) => !row.isPaymentAccount).map((row) => row.id),
  );
  return payments.filter((row) => !other.has(row.financeAccountId));
}

/** Used so far: it has a number or money, or the business added it itself. */
export function isSetUpPaymentAccount(account: {
  accountNumber: string | null;
  code: string;
  currentBalance: string | number;
}) {
  return (
    Boolean(account.accountNumber) ||
    Number(account.currentBalance) !== 0 ||
    /^(payment|account)-/.test(account.code)
  );
}

/**
 * Where money can come from or go to: cash, each bank and each mobile banking
 * account. The two totals are left out, except while money recorded without a
 * bank is still on them, so it can be moved to the right one.
 */
export function paymentAccountChoices<
  T extends GroupablePayment & {
    accountNumber: string | null;
    code: string;
    financeAccount?: { sortOrder: number } | null;
    providerName: string | null;
    type: string;
  },
>(payments: T[]) {
  return uniquePaymentAccounts(
    payments.filter(
      (row) => !isMoneyParent(row) || Number(row.currentBalance) !== 0,
    ),
  )
    .map((row) => ({
      balance: Number(row.currentBalance),
      id: String(row.id),
      isDefault: row.isDefault,
      /** Money that no bank or mobile account is chosen for yet. */
      isParent: isMoneyParent(row),
      isUsed: isSetUpPaymentAccount(row),
      name: row.name,
      provider: row.providerName,
      sortOrder: row.financeAccount?.sortOrder ?? 900,
      type: row.type as "bank" | "cash" | "mobile_banking",
    }))
    .sort(
      (left, right) =>
        Number(right.isDefault) - Number(left.isDefault) ||
        Number(right.isUsed) - Number(left.isUsed) ||
        left.sortOrder - right.sortOrder ||
        left.name.localeCompare(right.name),
    );
}

/**
 * An account with its other names: a default account is renamed on the
 * business's payment account, and some had another name before.
 */
export function withOtherNames<T extends { code: string; id: number }>(
  account: T,
  payments: Array<{ financeAccountId: number; name: string }>,
) {
  const former = FORMER_ACCOUNT_NAMES[account.code];
  return {
    ...account,
    alsoNamed: [
      ...payments
        .filter((row) => row.financeAccountId === account.id)
        .map((row) => row.name),
      ...(former ? [former] : []),
    ],
  };
}
