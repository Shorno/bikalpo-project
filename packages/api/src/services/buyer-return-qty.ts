export function computeLineReturnableQty(input: {
  deliveredQty: number;
  returnedQty: number;
  reservedInOpenReturns: number;
  invoiceLineQty: number;
}) {
  const cap = Math.max(
    0,
    input.deliveredQty - input.returnedQty - input.reservedInOpenReturns,
  );
  return Math.min(input.invoiceLineQty, cap);
}