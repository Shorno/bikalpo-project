import { describe, expect, test } from "bun:test";
import { matchSellerLines, sellerIdFromInput } from "./seller-cart-match";

const stock = [
  {
    productId: 1,
    variantId: 11,
    catalogVariantId: 100,
    availableQty: 3,
    exchangeEnabled: true,
  },
  {
    productId: 2,
    variantId: 22,
    catalogVariantId: 200,
    availableQty: 5,
    exchangeEnabled: false,
  },
];
const catalog = new Map<number, number | null>([
  [901, 100],
  [902, 200],
  [903, 300],
  [11, 100],
]);
const line = (
  variantId: number,
  quantity: number,
  cylinderSaleMode: "new" | "exchange" = "new",
) => ({ productId: variantId, variantId, quantity, cylinderSaleMode });

describe("seller at checkout", () => {
  test("reads a typed ID and a scanned store link", () => {
    expect(sellerIdFromInput("  #SELLER-2026-000001 ")).toBe(
      "SELLER-2026-000001",
    );
    expect(
      sellerIdFromInput("https://bikalpo.com/stores/mirpur-bazar-store?a=1"),
    ).toBe("mirpur-bazar-store");
    expect(sellerIdFromInput("/stores/%E0%zz")).toBe("%E0%zz");
  });

  test("finds the seller's own product, and what is missing", () => {
    const [found, noExchange, unknown] = matchSellerLines(
      [line(901, 3), line(902, 1, "exchange"), line(903, 1)],
      catalog,
      stock,
    );
    expect(found?.sellerProduct).toEqual({ productId: 1, variantId: 11 });
    expect(noExchange?.sellerProduct).toBeNull();
    expect(unknown?.sellerProduct).toBeNull();
    expect(unknown?.availableQty).toBe(0);
  });

  test("New and Exchange of one size share its stock", () => {
    const result = matchSellerLines(
      [line(901, 2), line(901, 2, "exchange")],
      catalog,
      stock,
    );
    expect(result.map((row) => row.sellerProduct)).toEqual([null, null]);
    expect(result[0]?.availableQty).toBe(3);
  });

  test("a cart already on the seller's product is checked too", () => {
    expect(
      matchSellerLines([line(11, 3)], catalog, stock)[0]?.sellerProduct,
    ).toEqual({ productId: 1, variantId: 11 });
    expect(
      matchSellerLines([line(11, 4)], catalog, stock)[0]?.sellerProduct,
    ).toBeNull();
  });
});
