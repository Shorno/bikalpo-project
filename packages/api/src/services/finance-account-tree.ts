import { ACCOUNTING_POSTING_RULES } from "@bikalpo-project/db/accounting";
import {
  BANK_PARENT_CODE,
  FORMER_ACCOUNT_NAMES,
  MOBILE_BANKING_PARENT_CODE,
} from "@bikalpo-project/db/accounting-defaults";

import { DISCREPANCY_ACCOUNT_CODE } from "./daybook-day";
import {
  type AccountGroup,
  type GroupableAccount,
  type GroupablePayment,
  normalizeAccountName,
  uniquePaymentAccounts,
} from "./finance-account-groups";
import {
  DELIVERY_INCOME_CODE,
  OTHER_INCOME_CODE,
  SALES_DISCOUNT_CODE,
} from "./sale-income";

/**
 * Accounts under a parent (client's Finance.pdf parts 4 and 6, 2026-12-24).
 *
 * "Bank Account" and "Mobile Banking (MFS)" show the sum of the banks and
 * mobile accounts under them. Money recorded without a specific bank is on the
 * parent itself, as its own part of that sum.
 */

/** The two accounts that only add up the ones under them. */
const MONEY_PARENTS = new Set<string>([
  BANK_PARENT_CODE,
  MOBILE_BANKING_PARENT_CODE,
]);

export function isMoneyParent(account: { code: string }) {
  return MONEY_PARENTS.has(account.code);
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

/**
 * Accounts the client reads with the opposite sign (Finance.pdf parts 7 and
 * 8): Sales Discount lowers income, so it is a minus; on Cash Over & Short a
 * minus is short and a plus is over.
 */
export function shownSign(account: {
  accountType: string;
  code: string;
  normalBalance: string;
}) {
  const lowersIncome =
    account.accountType === "income" && account.normalBalance === "debit";
  return lowersIncome || account.code === DISCREPANCY_ACCOUNT_CODE ? -1 : 1;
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
  DISCREPANCY_ACCOUNT_CODE,
  DELIVERY_INCOME_CODE,
  OTHER_INCOME_CODE,
  SALES_DISCOUNT_CODE,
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
 * The cash and bank accounts of a payment: Cash on Hand and Bank Account
 * first, then the banks in use and the rest of the client's list.
 */
export function paymentAccountChoices<
  T extends GroupablePayment & {
    accountNumber: string | null;
    code: string;
    financeAccount?: { sortOrder: number } | null;
    type: string;
  },
>(payments: T[]) {
  const first = (row: T, test: (row: T) => boolean) => (test(row) ? 0 : 1);
  return uniquePaymentAccounts(
    payments.filter((row) => row.type === "cash" || row.type === "bank"),
  )
    .sort(
      (left, right) =>
        [
          (row: T) => row.isDefault,
          (row: T) => row.type === "cash",
          (row: T) => isMoneyParent(row),
          (row: T) => isSetUpPaymentAccount(row),
        ]
          .map((test) => first(left, test) - first(right, test))
          .find((order) => order !== 0) ||
        (left.financeAccount?.sortOrder ?? 900) -
          (right.financeAccount?.sortOrder ?? 900) ||
        left.name.localeCompare(right.name),
    )
    .map((row) => ({
      balance: Number(row.currentBalance),
      id: String(row.id),
      isDefault: row.isDefault,
      name: row.name,
      type: row.type as "bank" | "cash",
    }));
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
