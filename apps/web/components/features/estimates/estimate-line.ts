/**
 * How an estimate line is named on every estimate page (client 2026-12-13):
 * "Product - Brand", then "- New" or "- Exchange" for LPG only.
 */
export function estimateLineName(item: {
  productLabel?: string | null;
  productName: string;
  saleType?: string | null;
}) {
  const name = item.productLabel || item.productName;
  return item.saleType ? `${name} - ${item.saleType}` : name;
}
