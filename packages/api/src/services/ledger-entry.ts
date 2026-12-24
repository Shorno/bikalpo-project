import { ledgerDescriptionValue } from "./finance-account-groups";

/**
 * Money In, Money Out, Opening Stock and Bill (due) write one row with the
 * total and one row per line. Together they are one entry: changing one side
 * alone would leave the books uneven.
 */
export type LedgerEntryRow = {
  amount: number | string;
  createdAt: Date;
  description: string | null;
  id: number;
};

const EXPENSE = /^expense:/;
/** The label only the total row carries, and where it sits in the entry. */
const TOTAL_ROW: Record<string, { first: boolean; label: string }> = {
  "bill due": { first: false, label: "Items" },
  "money in": { first: true, label: "Accounts" },
  "money out": { first: true, label: "Accounts" },
  "opening stock": { first: false, label: "Accounts" },
};

const cents = (value: number | string) => Math.round(Number(value) * 100);

export function ledgerEntryHead(description: string | null) {
  return (description?.split("|")[0] ?? "").trim().toLowerCase();
}

/**
 * Whether the row can be changed or deleted by hand. Every other kind also
 * moved an account, a stock value or a supplier's due that its row does not
 * tell, so it can't be undone from the row alone.
 */
export function isEditableLedgerRow(description: string | null) {
  const head = ledgerEntryHead(description);
  return head in TOTAL_ROW || head === "bill paid" || EXPENSE.test(head);
}

/** Entries that have to be read together with the rows around them. */
export function hasPartnerRows(description: string | null) {
  return ledgerEntryHead(description) in TOTAL_ROW;
}

/**
 * The rows of the entry that `id` belongs to: its total row and its lines.
 * `rows` are the owner's rows around it. Null when the other side is missing.
 */
export function findLedgerEntry<Row extends LedgerEntryRow>(
  rows: Row[],
  id: number,
): { lines: Row[]; total: Row } | null {
  const row = rows.find((item) => item.id === id);
  const head = ledgerEntryHead(row?.description ?? null);
  const rule = TOTAL_ROW[head];
  if (!row || !rule) return null;
  const isTotal = (item: Row) =>
    ledgerDescriptionValue(item.description, rule.label) !== null &&
    ledgerDescriptionValue(item.description, "Description") === null;

  // An entry's rows are written together, the total first or last.
  const ordered = rows
    .filter((item) => ledgerEntryHead(item.description) === head)
    .sort((a, b) => (rule.first ? a.id - b.id : b.id - a.id));
  const at = ordered.findIndex((item) => item.id === id);
  let start = at;
  while (start >= 0 && !isTotal(ordered[start]!)) start -= 1;
  const total = ordered[start];
  if (!total) return null;
  const lines: Row[] = [];
  for (const item of ordered.slice(start + 1)) {
    if (isTotal(item)) break;
    lines.push(item);
  }
  if (lines.length === 0) return null;

  const addsUp =
    cents(total.amount) ===
    lines.reduce((sum, line) => sum + cents(line.amount), 0);
  const together = lines.every(
    (line) => line.createdAt.getTime() === total.createdAt.getTime(),
  );
  return addsUp || together ? { lines, total } : null;
}

/**
 * The new amount of every row when `id` becomes `amount`, so both sides stay
 * equal. Null when the total of several lines is changed: nothing says which
 * line the difference belongs to.
 */
export function ledgerEntryAmounts<Row extends LedgerEntryRow>(
  entry: { lines: Row[]; total: Row },
  id: number,
  amount: number,
): Map<number, number> | null {
  const { lines, total } = entry;
  const next = new Map(lines.map((line) => [line.id, cents(line.amount)]));
  if (id !== total.id) next.set(id, cents(amount));
  else if (lines.length === 1) next.set(lines[0]!.id, cents(amount));
  else if (cents(amount) !== cents(total.amount)) return null;
  next.set(
    total.id,
    [...next.values()].reduce((sum, value) => sum + value, 0),
  );
  return new Map([...next].map(([key, value]) => [key, value / 100]));
}

/** What an entry's rows say in common; the first label found is used. */
const SHARED_LABELS = [
  ["Money In No", "Money Out No", "Opening Stock No", "Bill"],
  ["Name", "Supplier"],
  ["Reference"],
];

/** Puts the edited number, name and reference on another row of the entry. */
export function carrySharedDetails(description: string, edited: string) {
  let parts = description.split("|").map((part) => part.trim());
  let after = 0;
  for (const labels of SHARED_LABELS) {
    const isLabel = (part: string) =>
      labels.some((label) =>
        part.toLowerCase().startsWith(`${label.toLowerCase()}:`),
      );
    const source = edited
      .split("|")
      .map((part) => part.trim())
      .find(isLabel);
    const at = parts.findIndex(isLabel);
    if (!source) {
      if (at >= 0) parts = parts.filter((_, index) => index !== at);
      continue;
    }
    const value = source.slice(source.indexOf(":") + 1).trim();
    if (at >= 0) {
      const label = parts[at]!.slice(0, parts[at]!.indexOf(":"));
      parts[at] = `${label}: ${value}`;
      after = at;
    } else {
      after += 1;
      parts.splice(after, 0, source);
    }
  }
  return parts.join(" | ");
}
