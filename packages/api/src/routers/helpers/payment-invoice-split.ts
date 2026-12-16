/**
 * Payment History lists one row per invoice (client 2026-12-15): a payment
 * that covered an order's three invoices shows as three rows, not one row
 * with "INV-6, INV-7, INV-8".
 *
 * Payments are recorded against the order, not against invoices, so each
 * order's payments are applied to its invoices oldest first, in the order the
 * payments were made, each invoice taking up to its grand total. The row
 * amounts of a payment always add up to the payment. Whatever is left once
 * every invoice is covered goes on the last invoice it reached; a payment on
 * an order with no invoice yet stays one row with no invoice. Recorded
 * allocations, where a payment has them, win.
 */

export type SplitInvoice = { id: number; total: number };

export type SplitPayment = {
  id: number;
  orderId: number | null;
  amount: number;
  date: Date;
};

export type PaymentPiece = { invoiceId: number | null; amount: number };

const toPaisa = (value: number) => Math.round(value * 100);
const toTaka = (paisa: number) => paisa / 100;

export function splitPaymentsByInvoice(
  payments: SplitPayment[],
  /** Each order's invoices, oldest first. */
  invoicesByOrder: Map<number, SplitInvoice[]>,
  /** Recorded allocations by payment id, if any. */
  allocations: Map<number, PaymentPiece[]> = new Map(),
): Map<number, PaymentPiece[]> {
  return runSplit(payments, invoicesByOrder, allocations).pieces;
}

/**
 * What is still unpaid on each invoice, in taka, by the same rule as
 * Payment History: recorded allocations first, then each order's other
 * payments oldest first. Supplier Pay (client 2026-12-17) offers these dues.
 */
export function openInvoiceBalances(
  payments: SplitPayment[],
  invoicesByOrder: Map<number, SplitInvoice[]>,
  allocations: Map<number, PaymentPiece[]> = new Map(),
): Map<number, number> {
  const { open } = runSplit(payments, invoicesByOrder, allocations);
  return new Map([...open].map(([id, paisa]) => [id, toTaka(paisa)]));
}

function runSplit(
  payments: SplitPayment[],
  invoicesByOrder: Map<number, SplitInvoice[]>,
  allocations: Map<number, PaymentPiece[]>,
) {
  const pieces = new Map<number, PaymentPiece[]>();
  // What is still unpaid on each invoice, in paisa.
  const open = new Map<number, number>();
  for (const list of invoicesByOrder.values()) {
    for (const item of list) open.set(item.id, toPaisa(item.total));
  }

  // Recorded allocations first, so the rest fill what they left open.
  for (const row of payments) {
    const recorded = allocations.get(row.id);
    if (!recorded?.length) continue;
    pieces.set(row.id, recorded);
    for (const piece of recorded) {
      if (piece.invoiceId == null) continue;
      const left = open.get(piece.invoiceId) ?? 0;
      open.set(piece.invoiceId, Math.max(0, left - toPaisa(piece.amount)));
    }
  }

  const ordered = [...payments].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.id - b.id,
  );
  for (const row of ordered) {
    if (pieces.has(row.id)) continue;
    const invoices = row.orderId ? (invoicesByOrder.get(row.orderId) ?? []) : [];
    const list: PaymentPiece[] = [];
    let left = toPaisa(row.amount);
    for (const item of invoices) {
      if (left <= 0) break;
      const unpaid = open.get(item.id) ?? 0;
      if (unpaid <= 0) continue;
      const take = Math.min(unpaid, left);
      open.set(item.id, unpaid - take);
      left -= take;
      list.push({ invoiceId: item.id, amount: toTaka(take) });
    }
    // Overpaid: the extra sits on the last invoice reached (or the newest,
    // if all were already paid), never on a row with no invoice.
    if (left > 0) {
      const last = list.at(-1);
      const newest = invoices.at(-1);
      if (last) last.amount = toTaka(toPaisa(last.amount) + left);
      else list.push({ invoiceId: newest?.id ?? null, amount: toTaka(left) });
    }
    if (list.length === 0) list.push({ invoiceId: null, amount: row.amount });
    pieces.set(row.id, list);
  }
  return { pieces, open };
}
