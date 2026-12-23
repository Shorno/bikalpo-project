import { describe, expect, test } from "bun:test";

import { withApprovedDelivery } from "./product-delivery-rates";

/** Answers the rates query with these rows, and counts how often it is asked. */
function fakeDb(rows: unknown[]) {
  const state = { queries: 0 };
  const executor = {
    select: () => {
      state.queries += 1;
      return {
        from: () => ({ innerJoin: () => ({ where: async () => rows }) }),
      };
    },
  };
  return { executor: executor as never, state };
}

const cylinder = {
  variantId: 122,
  weightKg: "12.00",
  cost: "50.00",
  method: "per_unit",
  unit: "cylinder",
};

describe("withApprovedDelivery", () => {
  test("a smaller approved quantity lowers the fee and the charge", async () => {
    const { executor } = fakeDb([cylinder]);
    expect(
      await withApprovedDelivery(
        { deliveryFee: "500.00", shippingCost: "520.00" },
        [{ variantId: 122, quantity: 10, approvedQty: 5 }],
        executor,
      ),
    ).toEqual({ deliveryFee: "250.00", shippingCost: "270.00" });
  });

  test("pickup and unchanged orders are left alone without a query", async () => {
    const { executor, state } = fakeDb([cylinder]);
    const pickup = { deliveryFee: "0.00", shippingCost: "0.00" };
    const whole = { deliveryFee: "500.00", shippingCost: "500.00" };
    expect(
      await withApprovedDelivery(
        pickup,
        [{ variantId: 122, quantity: 10, approvedQty: 5 }],
        executor,
      ),
    ).toBe(pickup);
    expect(
      await withApprovedDelivery(
        whole,
        [{ variantId: 122, quantity: 10, approvedQty: 10 }],
        executor,
      ),
    ).toBe(whole);
    expect(state.queries).toBe(0);
  });
});
