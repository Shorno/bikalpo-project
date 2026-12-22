import assert from "node:assert/strict";
import test from "node:test";
import { approveOrderLine, splitDiscount } from "./retailer-order-review";

const line = {
  id: 7,
  productName: "Bengal LPG Cylinder",
  quantity: 4,
  unitPrice: "1500.00",
  inventoryQty: "4",
  expectedEmptyPackQty: 4,
};

test("an order line approved in full stays as ordered", () => {
  assert.deepEqual(approveOrderLine(line, 4), {
    id: 7,
    releaseQty: 0,
    values: {
      modifiedQty: null,
      inventoryQty: "4",
      totalPrice: "6000.00",
      expectedEmptyPackQty: 4,
    },
  });
});

test("approving less gives the rest of the stock back", () => {
  assert.deepEqual(approveOrderLine(line, 3), {
    id: 7,
    releaseQty: 1,
    values: {
      modifiedQty: 3,
      inventoryQty: "3.00",
      totalPrice: "4500.00",
      expectedEmptyPackQty: 3,
    },
  });
  // A line with its own stock unit (2.5 KG per pack) and no empties.
  const packed = approveOrderLine(
    { ...line, inventoryQty: "10.00", expectedEmptyPackQty: 0 },
    1,
  );
  assert.equal(packed.releaseQty, 7.5);
  assert.equal(packed.values.inventoryQty, "2.50");
  assert.equal(packed.values.expectedEmptyPackQty, 0);
});

test("a line can be refused, but never raised", () => {
  const none = approveOrderLine(line, 0);
  assert.equal(none.values.modifiedQty, 0);
  assert.equal(none.releaseQty, 4);
  assert.equal(none.values.totalPrice, "0.00");
  assert.throws(() => approveOrderLine(line, 5), /cannot exceed/);
});

test("the offer part of a discount never exceeds the discount", () => {
  const before = {
    discount: "120.00",
    productDiscount: "80.00",
    couponDiscount: "40.00",
    rewardDiscount: "0.00",
  };
  assert.deepEqual(splitDiscount(before, 60), {
    productDiscount: "40.00",
    couponDiscount: "20.00",
    rewardDiscount: "0.00",
  });
  assert.deepEqual(splitDiscount(before, 200), {
    productDiscount: "80.00",
    couponDiscount: "40.00",
    rewardDiscount: "0.00",
  });
  assert.equal(
    splitDiscount({ ...before, discount: "0.00", productDiscount: "0.00" }, 50)
      .productDiscount,
    "0.00",
  );
});
