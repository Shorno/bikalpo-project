/** The Sales Report's sums, from invoices and their returns. */

export type SalesReportRow = {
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
  /** Before the discount, charges included. */
  amount: number;
  discount: number;
  returned: number;
  /** Amount less discount less return. */
  net: number;
};

const round = (value: number) => Math.round(value * 100) / 100;

export function salesReportNet(row: {
  amount: number;
  discount: number;
  returned: number;
}) {
  return round(row.amount - row.discount - row.returned);
}

/** Total Invoice, Total Sales, Discount, Return and Net Sales. */
export function salesReportTotals(rows: SalesReportRow[]) {
  const sum = (key: "amount" | "discount" | "returned" | "net") =>
    round(rows.reduce((total, row) => total + row[key], 0));
  return {
    invoices: rows.length,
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
