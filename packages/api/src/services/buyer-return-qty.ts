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
