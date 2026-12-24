import {
  isPosLedgerMirror,
  ledgerDescriptionValue,
} from "./finance-account-groups";

/**
 * Daybook rules with no database access (client Daybook.pdf, 2026-12-22):
 * the day's window, and one line per event out of the finance ledger, which
 * writes a row for each account an entry touches.
 */

export const DISCREPANCY_ACCOUNT_CODE = "6801-discrepancy";

/** An entry on Cash Over & Short: a day's difference between cash and books. */
export function isCashDifference(row: {
  code: string;
  description: string | null;
}) {
  return row.code === DISCREPANCY_ACCOUNT_CODE || isDayClose(row.description);
}

/**
 * How Cash Over & Short counts in the reports (client's Finance.pdf part 8):
 * the days are added up, and what is left is Other Income when cash was over
 * and an expense when it was short.
 */
export function cashOverShort(shortage: number) {
  return {
    expense: money(Math.max(0, shortage)),
    income: money(Math.max(0, -shortage)),
  };
}

/** Bangladesh has no daylight saving, so a day is always 24 hours at +06:00. */
export function dhakaDayRange(date: string) {
  const start = new Date(`${date}T00:00:00.000+06:00`);
  return { end: new Date(start.getTime() + 24 * 60 * 60 * 1000), start };
}

/** Money received, money paid, or booked with no money moving yet. */
export type DaybookFlow = "in" | "none" | "out";

export type LedgerEventKind =
  | "bill"
  | "customer_advance"
  | "discrepancy"
  | "expense"
  | "fixed_asset"
  | "loan"
  | "money_in"
  | "money_out"
  | "opening_stock"
  | "other"
  | "purchase"
  | "sale"
  | "supplier_payment";

export type LedgerEvent = {
  amount: number;
  at: Date;
  flow: DaybookFlow;
  /** Entered with a date only, so there is no real time to show. */
  hasTime: boolean;
  key: string;
  kind: LedgerEventKind;
  label: string;
  reference: string | null;
};

type LedgerRow = {
  amount: string | number;
  createdAt: Date;
  description: string | null;
  direction: "credit" | "debit";
  entryType: string;
  id: number;
};

type EventType = Pick<LedgerEvent, "flow" | "kind" | "label">;

/** Keyed by the first part of the ledger description, in lower case. */
const EVENT_TYPES: Record<string, EventType> = {
  "bill due": { flow: "none", kind: "bill", label: "Bill (due)" },
  "bill paid": { flow: "out", kind: "bill", label: "Bill paid" },
  "customer advance payment": {
    flow: "in",
    kind: "customer_advance",
    label: "Customer advance",
  },
  "fixed asset purchase": {
    flow: "out",
    kind: "fixed_asset",
    label: "Fixed asset",
  },
  "loan received": { flow: "in", kind: "loan", label: "Loan received" },
  "money in": { flow: "in", kind: "money_in", label: "Money in" },
  "money out": { flow: "out", kind: "money_out", label: "Money out" },
  "opening stock": {
    flow: "none",
    kind: "opening_stock",
    label: "Opening stock",
  },
  "product purchase": { flow: "out", kind: "purchase", label: "Purchase" },
  "product purchase due": {
    flow: "none",
    kind: "purchase",
    label: "Purchase (due)",
  },
  "product sale": { flow: "in", kind: "sale", label: "Sale" },
  "product sale due": { flow: "none", kind: "sale", label: "Sale (due)" },
  "supplier advance payment": {
    flow: "out",
    kind: "supplier_payment",
    label: "Supplier advance",
  },
};

/** Rows that repeat an entry another row already tells. */
function isRepeat(row: LedgerRow, head: string) {
  return (
    isPosLedgerMirror(row) ||
    head === "supplier bill tracker" ||
    head === "supplier expense payment" ||
    /\|\s*cogs\s*$/i.test(row.description ?? "")
  );
}

/**
 * A close-day difference is written like Money In / Money Out, so Profit &
 * Loss and the ledger already count it; only its number tells it apart.
 */
const DAY_CLOSE_NUMBER = "CLOSE-";

export function dayCloseNumber(date: string) {
  return `${DAY_CLOSE_NUMBER}${date.replaceAll("-", "")}`;
}

function isDayClose(description: string | null) {
  return /\bmoney (in|out) no: CLOSE-/i.test(description ?? "");
}

function eventType(row: LedgerRow, head: string): EventType {
  if (row.entryType === "expense" || head.startsWith("expense:")) {
    return { flow: "out", kind: "expense", label: "Expense" };
  }
  if (isDayClose(row.description)) {
    return {
      flow: row.direction === "credit" ? "in" : "out",
      kind: "discrepancy",
      label: "Cash Over & Short",
    };
  }
  if (head.startsWith("supplier payment")) {
    return {
      flow: "out",
      kind: "supplier_payment",
      label: "Supplier payment",
    };
  }
  if (row.entryType === "purchase_cash" && !EVENT_TYPES[head]) {
    return { flow: "out", kind: "purchase", label: "Purchase" };
  }
  if (row.entryType === "purchase_credit" && !EVENT_TYPES[head]) {
    return { flow: "none", kind: "purchase", label: "Purchase (due)" };
  }
  if (head.startsWith("void:")) {
    return { flow: "in", kind: "other", label: "Expense voided" };
  }
  return (
    EVENT_TYPES[head] ?? {
      flow: row.direction === "credit" ? "in" : "out",
      kind: "other",
      label: "Other entry",
    }
  );
}

const DOCUMENT_LABELS = [
  "Money In No",
  "Money Out No",
  "Opening Stock No",
  "Bill",
  "Sale",
  "Loan",
  "Advance",
  "Reference",
];
const PARTY_LABELS = ["Name", "Supplier", "Customer", "Payee", "Lender"];

function firstValue(description: string, labels: string[]) {
  for (const label of labels) {
    const value = ledgerDescriptionValue(description, label);
    if (value) return value;
  }
  return null;
}

/** "Shop rent (Rent)" on an expense row, without the category. */
function expenseTitle(description: string) {
  return (
    ledgerDescriptionValue(description, "Expense")
      ?.replace(/\s*\([^()]*\)\s*$/, "")
      .trim() || null
  );
}

function isDateOnly(date: Date) {
  return (
    date.getHours() === 12 &&
    date.getMinutes() === 0 &&
    date.getSeconds() === 0 &&
    date.getMilliseconds() === 0
  );
}

/**
 * One event per entry. An entry's rows share their moment, their first words,
 * their number and their party; the biggest row carries the total.
 */
export function ledgerEvents(rows: LedgerRow[]): LedgerEvent[] {
  const events = new Map<string, LedgerEvent>();
  for (const row of rows) {
    const description = row.description ?? "";
    const head = (description.split("|")[0] ?? "").trim().toLowerCase();
    if (isRepeat(row, head)) continue;

    const type = eventType(row, head);
    const document = firstValue(description, DOCUMENT_LABELS);
    const party =
      type.kind === "discrepancy"
        ? null
        : firstValue(description, PARTY_LABELS);
    const amount = Number(row.amount) || 0;
    // Each expense line is its own expense.
    const key =
      type.kind === "expense" || type.kind === "other"
        ? `row:${row.id}`
        : [row.createdAt.getTime(), head, document, party].join("|");
    const existing = events.get(key);
    if (existing) {
      existing.amount = Math.max(existing.amount, amount);
      continue;
    }
    const title =
      type.kind === "expense"
        ? expenseTitle(description)
        : type.kind === "discrepancy"
          ? "Cash difference at day close"
          : null;
    events.set(key, {
      ...type,
      amount,
      at: row.createdAt,
      hasTime: !isDateOnly(row.createdAt),
      key: `ledger:${row.id}`,
      reference:
        [title, party, title ? null : document].filter(Boolean).join(" · ") ||
        (type.kind === "other"
          ? description.split("|")[0]?.trim() || null
          : null),
    });
  }
  return Array.from(events.values());
}

const money = (value: number) => Math.round(value * 100) / 100;

/** Counted minus system cash, and how it goes into the books. */
export function dayCloseDifference(countedCash: number, systemCash: number) {
  const difference = money(countedCash - systemCash);
  return {
    amount: Math.abs(difference),
    difference,
    // A shortage is an expense; extra cash lowers that expense.
    direction: difference < 0 ? ("debit" as const) : ("credit" as const),
  };
}
