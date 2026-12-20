/**
 * What the buyer can still return on one line of a delivered invoice: the
 * invoiced quantity minus units of that line already in a buyer return on
 * the same invoice (open or collected). `order_item.returned_qty` is not
 * used: it counts units cancelled before delivery.
 */
export function computeLineReturnableQty(input: {
  invoiceLineQty: number;
  alreadyInReturns: number;
}) {
  return Math.max(0, input.invoiceLineQty - input.alreadyInReturns);
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * How a settled return's amount is used (client rules case 5): it first
 * comes off what is still due, oldest invoice first, because money never
 * paid can't be refunded. What is left is owed back to the buyer. For a
 * return made from an invoice or an order the refund is capped at what was
 * paid on those invoices; with no reference all of the rest is owed back.
 */
export function allocateReturnSettlement(input: {
  /** Oldest first. */
  invoices: Array<{ id: number; due: number; paid: number }>;
  amount: number;
  capRefundAtPaid: boolean;
}) {
  let left = roundMoney(Math.max(0, input.amount));
  const takes: Array<{ id: number; take: number }> = [];
  for (const row of input.invoices) {
    if (left <= 0) break;
    const take = roundMoney(Math.min(left, Math.max(0, row.due)));
    if (take <= 0) continue;
    takes.push({ id: row.id, take });
    left = roundMoney(left - take);
  }
  const paid = roundMoney(
    input.invoices.reduce((sum, row) => sum + Math.max(0, row.paid), 0),
  );
  const refund = input.capRefundAtPaid ? roundMoney(Math.min(left, paid)) : left;
  return {
    takes,
    reversal: roundMoney(takes.reduce((sum, row) => sum + row.take, 0)),
    refund,
  };
}
