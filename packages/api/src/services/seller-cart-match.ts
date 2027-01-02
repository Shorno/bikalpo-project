export type SellerCartLine = {
  productId: number;
  variantId: number;
  quantity: number;
  cylinderSaleMode: "new" | "exchange";
};

export type SellerStockRow = {
  productId: number;
  variantId: number;
  catalogVariantId: number;
  availableQty: number;
  exchangeEnabled: boolean;
};

/** A typed Seller ID, "#ID", or a scanned store link. */
export function sellerIdFromInput(input: string) {
  const text = input.trim();
  const link = text.match(/\/stores\/([^/?#\s]+)/i);
  if (link?.[1]) {
    try {
      return decodeURIComponent(link[1]);
    } catch {
      return link[1];
    }
  }
  return text.replace(/^#\s*/, "");
}

/**
 * Matches cart lines to the seller's own products of the same size. New and
 * Exchange of one size share its stock. A line the cart already has as the
 * seller's product keeps it.
 */
export function matchSellerLines(
  lines: readonly SellerCartLine[],
  catalogByVariant: ReadonlyMap<number, number | null>,
  stock: readonly SellerStockRow[],
) {
  const wanted = new Map<number, number>();
  for (const line of lines) {
    const catalogId = catalogByVariant.get(line.variantId);
    if (catalogId == null) continue;
    wanted.set(catalogId, (wanted.get(catalogId) ?? 0) + line.quantity);
  }
  return lines.map((line) => {
    const catalogId = catalogByVariant.get(line.variantId);
    const rows = stock.filter(
      (row) =>
        row.catalogVariantId === catalogId &&
        (line.cylinderSaleMode !== "exchange" || row.exchangeEnabled),
    );
    const own = rows.find((row) => row.variantId === line.variantId);
    const candidates = own ? [own] : rows;
    const enough = candidates.find(
      (row) => row.availableQty >= (wanted.get(row.catalogVariantId) ?? 0),
    );
    return {
      variantId: line.variantId,
      cylinderSaleMode: line.cylinderSaleMode,
      sellerProduct: enough
        ? { productId: enough.productId, variantId: enough.variantId }
        : null,
      /** What the seller has, when that is less than the cart asks for. */
      availableQty: enough
        ? null
        : Math.max(0, ...candidates.map((row) => row.availableQty)),
    };
  });
}
