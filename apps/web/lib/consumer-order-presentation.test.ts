import assert from "node:assert/strict";
import test from "node:test";
import {
  consumerLineDetails,
  consumerLineSummary,
  getConsumerOrderPresentation,
  getConsumerTrackingSteps,
  mainOrderLine,
  orderProductCount,
} from "./consumer-order-presentation";

const placed = new Date("2026-12-24T04:00:00Z");
const cancelled = new Date("2026-12-24T05:00:00Z");
const KEYS = [
  "placed",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
];
const journey = (phase: string, reached: number) => ({
  phase,
  fulfillmentMode: null,
  steps: KEYS.map((key, index) => ({
    key,
    state:
      index < reached ? "complete" : index === reached ? "current" : "upcoming",
    completedAt: index <= reached ? placed : null,
  })),
});
const line = {
  productName: "Omera LPG Cylinder",
  productSize: "12 KG cylinder",
  quantity: 1,
  totalPrice: "2135.00",
};

test("an order the shop refused reads Not accepted, not Cancelled", () => {
  const refused = { cancelKind: "rejected" };
  const own = { cancelKind: null };
  const over = journey("cancelled", 0);
  assert.equal(
    getConsumerOrderPresentation(refused, over).label,
    "Not accepted",
  );
  assert.equal(getConsumerOrderPresentation(own, over).label, "Cancelled");
});

test("a cancelled order's tracking stops at the cancellation", () => {
  const steps = getConsumerTrackingSteps(
    { cancelKind: null, cancelledAt: cancelled },
    journey("cancelled", 0),
  );
  assert.deepEqual(
    steps.map((step) => [step.label, step.date, step.tone]),
    [
      ["Order placed", placed, "default"],
      ["Cancelled", cancelled, "danger"],
    ],
  );
});

test("a waiting order reads Pending while the store has not confirmed it", () => {
  assert.equal(
    getConsumerOrderPresentation({}, journey("placed", 0)).label,
    "Pending",
  );
});

test("tracking follows Order placed, Store confirmed, Ready, Delivered", () => {
  const steps = getConsumerTrackingSteps({}, journey("preparing", 2));
  assert.deepEqual(
    steps.map((step) => step.label),
    ["Order placed", "Store confirmed", "Ready", "Delivered"],
  );
  assert.equal(steps[2]?.completed, false);
});

test("every step of a delivered order is done", () => {
  const steps = getConsumerTrackingSteps({}, journey("delivered", 4));
  assert.ok(steps.every((step) => step.completed));
  assert.deepEqual(
    steps.map((step) => step.label),
    ["Order placed", "Store confirmed", "Ready", "Delivered"],
  );
});

test("a failed delivery marks the Ready step", () => {
  const steps = getConsumerTrackingSteps({}, journey("delivery_issue", 3));
  assert.equal(steps[2]?.tone, "warning");
  assert.equal(steps[3]?.completed, false);
});

test("a cylinder says New or Exchange, other products say neither", () => {
  const details = (extra: object) => consumerLineDetails({ ...line, ...extra });
  assert.equal(
    details({ cylinderSaleMode: "exchange", exchangeCreditAmount: "1500.00" }),
    "12 KG cylinder · Exchange",
  );
  assert.equal(
    consumerLineSummary({
      ...line,
      cylinderSaleMode: "exchange",
      exchangeCreditAmount: "1500.00",
    }),
    "12 KG cylinder · Exchange × 1",
  );
  assert.equal(
    details({ cylinderSaleMode: "new", exchangeCreditAmount: "1500.00" }),
    "12 KG cylinder · New",
  );
  assert.equal(
    details({
      productSize: "Size 22 MM",
      cylinderSaleMode: "new",
      exchangeCreditAmount: "0.00",
    }),
    "Size 22 MM",
  );
});

test("the product with the largest amount names the order", () => {
  const clamp = {
    ...line,
    productName: "RFL Hose Clamp",
    totalPrice: "80.00",
  };
  assert.equal(mainOrderLine([clamp, line])?.productName, "Omera LPG Cylinder");
  assert.equal(mainOrderLine([]), null);
});

test("the count on the picture is products, not quantities or sizes", () => {
  const omera = { productId: 16, productName: "Omera LPG Cylinder" };
  const clamp = { productId: 37, productName: "RFL Hose Clamp" };
  assert.equal(orderProductCount([omera, clamp]), 2);
  // New and Exchange, or two sizes, of one product.
  assert.equal(orderProductCount([omera, omera]), 1);
  // A product deleted later still counts by its name.
  assert.equal(
    orderProductCount([omera, { productId: null, productName: "Old Stove" }]),
    2,
  );
});
