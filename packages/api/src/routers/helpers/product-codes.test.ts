import { describe, expect, test } from "bun:test";
import { saleModeProductCodes } from "./product-codes";

const cylinder = {
  skuCode: "01",
  name: "12 KG Cylinder",
  definition: { kind: "single", container: "cylinder" },
};
const variant = {
  brandId: 4,
  exchangeEnabled: true,
  sourceVariantOptionId: 9,
  sourceVariantOption: cylinder,
};
const coreProduct = { catalogCode: "04010101" };

describe("the Product ID a buyer sees for a size", () => {
  test("follows New and Exchange, with no brand in it", () => {
    const codes = saleModeProductCodes({ product: { coreProduct }, variant });
    expect(codes).toEqual({ new: "0401010100101", exchange: "0401010100102" });
    expect(
      saleModeProductCodes({
        product: { coreProduct },
        variant: { ...variant, brandId: 7 },
      }),
    ).toEqual(codes);
  });

  test("has no Exchange ID when the size is sold as New only", () => {
    expect(
      saleModeProductCodes({
        product: { coreProduct },
        variant: { ...variant, exchangeEnabled: false },
      }),
    ).toEqual({ new: "0401010100101", exchange: null });
  });

  test("ends in 00 for a product sold without a Type", () => {
    const code = "0202011700300";
    expect(
      saleModeProductCodes({
        product: { coreProduct: { catalogCode: "02020117" } },
        variant: {
          ...variant,
          exchangeEnabled: false,
          sourceVariantOption: { skuCode: "03", name: "50 KG Bag" },
        },
      }),
    ).toEqual({ new: code, exchange: code });
  });

  test("is empty for a product with no saved size", () => {
    expect(
      saleModeProductCodes({ product: { coreProduct }, variant: null }),
    ).toEqual({ new: null, exchange: null });
  });
});
