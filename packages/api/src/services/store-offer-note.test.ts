import { describe, expect, test } from "bun:test";

import { type StoreOfferNoteSource, storeOfferNote } from "./store-offer-note";

const offer = (
  values: Partial<StoreOfferNoteSource>,
): StoreOfferNoteSource => ({
  offerType: "flat",
  discountValue: "200.00",
  applyTo: "all_products",
  productName: "All Products",
  categoryName: null,
  minimumQuantity: "1.00",
  minimumOrderAmount: "0.00",
  ...values,
});

describe("storeOfferNote", () => {
  test("an order-total offer names the order amount", () => {
    expect(storeOfferNote(offer({ minimumOrderAmount: "10000.00" }))).toBe(
      "৳200 off orders of ৳10,000 or more",
    );
  });

  test("a minimum quantity offer names the product once", () => {
    expect(
      storeOfferNote(
        offer({
          offerType: "percentage",
          discountValue: "5.00",
          applyTo: "product",
          productName: "Omera Omera LPG Gas Cylinder",
          minimumQuantity: "5.00",
        }),
      ),
    ).toBe("5% off Omera LPG Gas Cylinder when you buy 5 or more");
  });

  test("both minimums are named", () => {
    expect(
      storeOfferNote(
        offer({
          applyTo: "category",
          categoryName: "LPG",
          minimumQuantity: 2,
          minimumOrderAmount: 5000,
        }),
      ),
    ).toBe("৳200 off LPG when you buy 2 or more on orders of ৳5,000 or more");
  });

  test("offers the product card already shows get no line", () => {
    expect(storeOfferNote(offer({}))).toBeNull();
    expect(
      storeOfferNote(offer({ offerType: "buy_x_get_y", minimumQuantity: 5 })),
    ).toBeNull();
  });
});
