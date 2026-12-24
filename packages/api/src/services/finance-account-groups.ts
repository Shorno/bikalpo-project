/**
 * One account per name (client 2026-12-21, item 21).
 *
 * Every business starts from shared default accounts (no owner). A shared
 * account can't hold one owner's balance, so posting flows keep the balance on
 * the owner's own copy, or on the owner's payment account for cash and bank.
 * These helpers put a default account and the owner's copies of it back
 * together, so lists show the name once with the owner's full balance.
 *
 * Pure logic only: callers must pass in one owner's rows plus the shared ones.
 */

const ACCOUNT_TYPE_ORDER = [
  "asset",
  "liability",
  "equity",
  "income",
  "cogs",
  "expense",
];

const CASH_ON_HAND = "cash on hand";

export type GroupableAccount = {
  accountType: string;
  code: string;
  currentBalance: string | number;
  id: number;
  name: string;
  /** null = shared default account */
  ownerId: string | null;
  sortOrder: number;
};

export type GroupablePayment = {
  currentBalance: string | number;
  financeAccountId: number;
  id: number;
  isDefault: boolean;
  name: string;
};

export type AccountGroup<
  TAccount extends GroupableAccount,
  TPayment extends GroupablePayment,
> = {
  /** The owner's money under this name; never another owner's. */
  balance: number;
  codes: string[];
  memberIds: number[];
  name: string;
  payments: TPayment[];
  /** The account new entries go to. */
  primary: TAccount;
  sortOrder: number;
};

function amount(value: string | number | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeAccountName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function pickFirst<T>(rows: T[], compare: (left: T, right: T) => number) {
  return [...rows].sort(compare)[0];
}

/** The payment account to use when several carry the same name. */
export function pickPrimaryPayment<T extends GroupablePayment>(payments: T[]) {
  return pickFirst(
    payments,
    (left, right) =>
      Number(right.isDefault) - Number(left.isDefault) ||
      Math.abs(amount(right.currentBalance)) -
        Math.abs(amount(left.currentBalance)) ||
      left.id - right.id,
  );
}

/**
 * The owner's copy to post to when several carry the same name: the one with
 * the default account's code (purchases and POS post by code), then the one
 * holding money, then the oldest.
 */
export function pickOwnerCopy<
  T extends Pick<GroupableAccount, "code" | "currentBalance" | "id">,
>(copies: T[], defaultCodes: string[]) {
  const codes = new Set(defaultCodes);
  return pickFirst(
    copies,
    (left, right) =>
      Number(codes.has(right.code)) - Number(codes.has(left.code)) ||
      Math.abs(amount(right.currentBalance)) -
        Math.abs(amount(left.currentBalance)) ||
      left.id - right.id,
  );
}

/** Payment accounts with the same type and name, shown once. */
export function uniquePaymentAccounts<
  T extends GroupablePayment & { type: string },
>(payments: T[]): T[] {
  const byName = new Map<string, T[]>();
  for (const payment of payments) {
    const key = `${payment.type}|${normalizeAccountName(payment.name)}`;
    byName.set(key, [...(byName.get(key) ?? []), payment]);
  }
  return Array.from(byName.values(), (rows) => {
    const primary = pickPrimaryPayment(rows) as T;
    return {
      ...primary,
      currentBalance: rows
        .reduce((sum, row) => sum + amount(row.currentBalance), 0)
        .toFixed(2),
    };
  });
}

export function groupFinanceAccounts<
  TAccount extends GroupableAccount,
  TPayment extends GroupablePayment,
>(
  accounts: TAccount[],
  payments: TPayment[],
): Array<AccountGroup<TAccount, TPayment>> {
  const paymentsByAccount = new Map<number, TPayment[]>();
  for (const payment of payments) {
    paymentsByAccount.set(payment.financeAccountId, [
      ...(paymentsByAccount.get(payment.financeAccountId) ?? []),
      payment,
    ]);
  }

  const copiesByCode = new Map(
    accounts
      .filter((account) => account.ownerId !== null)
      .map((account) => [account.code, account]),
  );
  const groups = new Map<string, { members: TAccount[]; name: string }>();
  for (const account of accounts) {
    // An owner can change a shared account for themselves. The name of a cash
    // or bank account is then on their payment account; any other change is on
    // their own copy, which keeps the shared account's code.
    const copy =
      account.ownerId === null ? copiesByCode.get(account.code) : undefined;
    const renamed =
      account.ownerId === null
        ? (copy?.name ??
          pickPrimaryPayment(paymentsByAccount.get(account.id) ?? [])?.name)
        : undefined;
    const name = renamed ?? account.name;
    const accountType = copy?.accountType ?? account.accountType;
    const key = `${accountType}|${normalizeAccountName(name)}`;
    const group = groups.get(key) ?? { members: [], name };
    group.members.push(account);
    groups.set(key, group);
  }

  return Array.from(groups.values(), ({ members, name }) => {
    const shared = members.filter((member) => member.ownerId === null);
    const copies = members.filter((member) => member.ownerId !== null);
    const groupPayments = members.flatMap(
      (member) => paymentsByAccount.get(member.id) ?? [],
    );
    const payment = pickPrimaryPayment(groupPayments);
    const primary =
      members.find((member) => member.id === payment?.financeAccountId) ??
      pickOwnerCopy(
        copies,
        shared.map((member) => member.code),
      ) ??
      (pickFirst(
        shared,
        (left, right) => left.sortOrder - right.sortOrder || left.id - right.id,
      ) as TAccount);

    return {
      balance: payment
        ? groupPayments.reduce((sum, row) => sum + amount(row.currentBalance), 0)
        : copies.reduce((sum, row) => sum + amount(row.currentBalance), 0),
      codes: members.map((member) => member.code),
      memberIds: members.map((member) => member.id),
      name,
      payments: groupPayments,
      primary,
      sortOrder: Math.min(...members.map((member) => member.sortOrder)),
    };
  }).sort(
    (left, right) =>
      Number(isCashOnHand(right)) - Number(isCashOnHand(left)) ||
      ACCOUNT_TYPE_ORDER.indexOf(left.primary.accountType) -
        ACCOUNT_TYPE_ORDER.indexOf(right.primary.accountType) ||
      left.sortOrder - right.sortOrder ||
      left.name.localeCompare(right.name),
  );
}

function isCashOnHand(group: { name: string; primary: GroupableAccount }) {
  return (
    group.primary.accountType === "asset" &&
    (group.primary.code === "1001-cash-on-hand" ||
      normalizeAccountName(group.name) === CASH_ON_HAND)
  );
}

/** Report rows with the same label become one row. */
export function mergeRowsByLabel<T extends { amount: number; label: string }>(
  rows: T[],
): T[] {
  const merged = new Map<string, T>();
  for (const row of rows) {
    const key = normalizeAccountName(row.label);
    const existing = merged.get(key);
    merged.set(
      key,
      existing ? { ...existing, amount: existing.amount + row.amount } : row,
    );
  }
  return Array.from(merged.values());
}

/** The value of "Label: value" in a "a | Label: value | b" description. */
export function ledgerDescriptionValue(
  description: string | null | undefined,
  label: string,
) {
  const prefix = `${label.toLowerCase()}:`;
  const segment = (description ?? "")
    .split("|")
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().startsWith(prefix));
  return segment?.slice(prefix.length).trim() || null;
}

const ACCOUNT_LABELS = new Set([
  "account",
  "cash/bank",
  "deposit account",
  "equity account",
  "inventory account",
  "payment account",
]);

/**
 * An entry's text with an account's new name. Entries find their account by
 * the name in the text, so a rename has to be carried into the older ones.
 */
export function renameInDescription(
  description: string,
  from: string,
  to: string,
) {
  return description
    .split("|")
    .map((part) => {
      const [, label = "", value = ""] = /^\s*([^:]+):\s*(.*?)\s*$/.exec(part) ?? [];
      return ACCOUNT_LABELS.has(label.toLowerCase()) &&
        normalizeAccountName(value) === normalizeAccountName(from)
        ? part.replace(value, () => to)
        : part;
    })
    .join("|");
}

/**
 * Wholesaler POS sales write both a journal and these ledger rows. Reports
 * read the sale from its journal or from the sale itself, so the ledger rows
 * must be skipped or the sale counts twice.
 */
export function isPosLedgerMirror(row: {
  description: string | null;
  entryType: string;
}) {
  return (
    row.entryType === "sale" &&
    (row.description ?? "").startsWith("Warehouse POS sale ")
  );
}

// Rows that point at a finance account without naming it as "Account: X".
const ACCOUNT_SIDE_ROW =
  /^(product purchase due|product sale due|supplier advance payment|customer advance payment)\b|\|\s*cogs\s*$/i;
// Supplier tracker rows: their reference is a supplier, not an account.
const SUPPLIER_ROW = /^supplier (bill|payment)\b/i;

/**
 * Which of the owner's accounts a ledger row belongs to.
 *
 * `referenceId` is an expense, supplier, payment account or finance account id
 * depending on the flow, and those ids overlap, so the row's type and text
 * decide which one it is.
 */
export function resolveLedgerRowTargets(
  row: { description: string | null; referenceId: number; referenceType: string },
  lookup: {
    accountById: (id: number) =>
      | {
          /** What this business called it, or it was called before. */
          alsoNamed?: string[];
          name: string;
          ownerId: string | null;
        }
      | undefined;
    paymentById: (id: number) => { name: string } | undefined;
    /** Payment account id for a name, or undefined. */
    paymentIdByName: (name: string) => number | undefined;
  },
): { financeAccountIds: number[]; paymentAccountIds: number[] } {
  const financeAccountIds = new Set<number>();
  const paymentAccountIds = new Set<number>();
  const description = row.description ?? "";
  const isAdjustment = row.referenceType === "adjustment";

  const moneyName =
    ledgerDescriptionValue(description, "Payment account") ??
    ledgerDescriptionValue(description, "Deposit account") ??
    // Money In / Money Out write a separate row for the cash side.
    (isAdjustment ? null : ledgerDescriptionValue(description, "Cash/Bank"));
  const namedPayment = moneyName ? lookup.paymentIdByName(moneyName) : undefined;
  if (namedPayment !== undefined) paymentAccountIds.add(namedPayment);

  if (isAdjustment && !SUPPLIER_ROW.test(description)) {
    const account = lookup.accountById(row.referenceId);
    const payment = lookup.paymentById(row.referenceId);
    const accountName =
      ledgerDescriptionValue(description, "Account") ??
      ledgerDescriptionValue(description, "Inventory account") ??
      ledgerDescriptionValue(description, "Equity account");
    const namesAccount =
      accountName !== null &&
      account !== undefined &&
      [account.name, ...(account.alsoNamed ?? [])].some(
        (name) =>
          normalizeAccountName(accountName) === normalizeAccountName(name),
      );
    const namesPayment =
      accountName !== null &&
      payment !== undefined &&
      normalizeAccountName(accountName) === normalizeAccountName(payment.name);
    const owned = account !== undefined && account.ownerId !== null;

    if (namesAccount) {
      financeAccountIds.add(row.referenceId);
    } else if (namesPayment) {
      paymentAccountIds.add(row.referenceId);
    } else if (accountName !== null || ACCOUNT_SIDE_ROW.test(description)) {
      // The account was renamed since, or the row never names it.
      if (owned) financeAccountIds.add(row.referenceId);
    } else if (payment) {
      paymentAccountIds.add(row.referenceId);
    } else if (owned) {
      financeAccountIds.add(row.referenceId);
    }
  }

  return {
    financeAccountIds: Array.from(financeAccountIds),
    paymentAccountIds: Array.from(paymentAccountIds),
  };
}
