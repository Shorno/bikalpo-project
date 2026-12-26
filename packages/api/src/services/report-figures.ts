/** The sums of the Sales and Purchase Reports. */

export type ReportAmounts = {
  /** Before the discount, charges included. */
  amount: number;
  discount: number;
  returned: number;
  /** Amount less discount less return. */
  net: number;
};

export type SalesReportRow = ReportAmounts & {
  /** What the Sales View opens. */
  kind: "pos" | "invoice";
  id: number;
  invoiceNumber: string;
  /** "YYYY-MM-DD" in Bangladesh, the day the goods were handed over. */
  day: string;
  /** The same person at the till and online has the same key. */
  customerKey: string;
  customer: string;
  phone: string | null;
};

export type PurchaseReportRow = ReportAmounts & {
  /** An order from a wholesaler, or a purchase entered by hand. */
  kind: "order" | "manual";
  id: number;
  number: string;
  /** "YYYY-MM-DD" in Bangladesh, the day the goods arrived. */
  day: string;
  supplierKey: string;
  supplier: string;
  phone: string | null;
};

export type BillStatus = "paid" | "partial" | "unpaid" | "overdue";

export type PayableReportRow = {
  /** A wholesaler's invoice, or the bill of a purchase entered by hand. */
  kind: "invoice" | "manual";
  id: number;
  number: string;
  /** The order the invoice belongs to: a wholesaler is paid by order. */
  orderId: number | null;
  orderNumber: string;
  /** "YYYY-MM-DD" in Bangladesh, the day the goods arrived. */
  day: string;
  supplierKey: string;
  supplier: string;
  phone: string | null;
  /** "YYYY-MM-DD"; none when the supplier gave no credit days. */
  dueDay: string | null;
  /** Less what was sent back. */
  total: number;
  due: number;
  status: BillStatus;
};

export type ReceivableReportRow = {
  /** A delivered invoice, or a counter sale with a due left. */
  kind: "invoice" | "pos";
  id: number;
  number: string;
  /** "YYYY-MM-DD" in Bangladesh, the day the goods were handed over. */
  day: string;
  /** The customer page's key. */
  customerKey: string;
  customer: string;
  phone: string | null;
  /** "YYYY-MM-DD"; none when the customer was given no credit days. */
  dueDay: string | null;
  /** Less what was sent back. */
  total: number;
  due: number;
  status: BillStatus;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function reportNet(row: Omit<ReportAmounts, "net">) {
  return round(row.amount - row.discount - row.returned);
}

/** His line of totals: how many, Amount, Discount, Return and Net. */
export function reportTotals(rows: ReportAmounts[]) {
  const sum = (key: keyof ReportAmounts) =>
    round(rows.reduce((total, row) => total + row[key], 0));
  return {
    count: rows.length,
    amount: sum("amount"),
    discount: sum("discount"),
    returned: sum("returned"),
    net: sum("net"),
  };
}

/**
 * What came back per invoice. A return made on the whole order names no
 * invoice: it comes off the order's invoices, the oldest first, and never
 * gets lost.
 */
export function returnsByInvoice(
  invoices: Array<{ id: number; orderId: number; total: number }>,
  returns: Array<{ orderId: number; invoiceId: number | null; amount: number }>,
) {
  const returned = new Map<number, number>();
  const add = (id: number, amount: number) =>
    returned.set(id, round((returned.get(id) ?? 0) + amount));
  const known = new Set(invoices.map((row) => row.id));
  const named = (row: { invoiceId: number | null }) =>
    row.invoiceId !== null && known.has(row.invoiceId);

  for (const row of returns) {
    if (row.invoiceId !== null && named(row)) add(row.invoiceId, row.amount);
  }
  for (const row of returns) {
    if (named(row)) continue;
    const own = invoices
      .filter((item) => item.orderId === row.orderId)
      .sort((a, b) => a.id - b.id);
    let left = row.amount;
    for (const [index, item] of own.entries()) {
      if (left <= 0) break;
      const room = Math.max(0, item.total - (returned.get(item.id) ?? 0));
      const take = index === own.length - 1 ? left : Math.min(left, room);
      if (take > 0) add(item.id, take);
      left = round(left - take);
    }
  }
  return returned;
}

/**
 * Delivered invoices as one row per order: an order that came in parts shows
 * once, on the day of its latest delivery.
 */
export function purchaseOrderFigures(
  invoices: Array<{
    orderId: number;
    at: Date;
    total: number;
    discount: number;
    returned: number;
  }>,
) {
  const orders = new Map<
    number,
    {
      orderId: number;
      at: Date;
      amount: number;
      discount: number;
      returned: number;
    }
  >();
  for (const row of invoices) {
    const known = orders.get(row.orderId);
    orders.set(row.orderId, {
      orderId: row.orderId,
      at: known && known.at > row.at ? known.at : row.at,
      amount: round((known?.amount ?? 0) + row.total + row.discount),
      discount: round((known?.discount ?? 0) + row.discount),
      returned: round((known?.returned ?? 0) + row.returned),
    });
  }
  return [...orders.values()];
}

/**
 * Overdue is a due left after its due date; without a date it never is. His
 * Receivable list calls a part-paid invoice Partial, his Payable list does not.
 */
export function billStatus(
  bill: { total: number; due: number; dueDay: string | null },
  today: string,
  { partial = false } = {},
): BillStatus {
  if (bill.due <= 0) return "paid";
  if (bill.dueDay !== null && bill.dueDay < today) return "overdue";
  return partial && bill.due < bill.total ? "partial" : "unpaid";
}

/** How many bills, and their Outstanding, Paid and Overdue. */
export function billTotals(
  rows: Array<Pick<PayableReportRow, "total" | "due" | "status">>,
) {
  const sum = (value: (row: (typeof rows)[number]) => number) =>
    round(rows.reduce((total, row) => total + value(row), 0));
  return {
    count: rows.length,
    outstanding: sum((row) => row.due),
    paid: sum((row) => row.total - row.due),
    overdue: sum((row) => (row.status === "overdue" ? row.due : 0)),
  };
}
