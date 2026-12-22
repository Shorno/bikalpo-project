import assert from "node:assert/strict";
import test from "node:test";
import {
  retailerDeliveryStatus,
  retailerDeliveryTracking,
} from "./retailer-delivery";

const invoiced = new Date("2026-12-23T04:00:00Z");
const assigned = new Date("2026-12-23T05:00:00Z");
const left = new Date("2026-12-23T06:00:00Z");
const arrived = new Date("2026-12-23T07:00:00Z");

const bill = {
  createdAt: invoiced,
  deliveredAt: null as Date | null,
  deliveryStatus: "not_assigned",
  fulfillmentMode: "internal_delivery" as string | null,
  deliverymanId: null as string | null,
};
const labels = (steps: ReturnType<typeof retailerDeliveryTracking>) =>
  steps.map((step) => `${step.completed ? "✓" : "·"} ${step.label}`);

test("a delivery is ready until a delivery man has it", () => {
  assert.equal(retailerDeliveryStatus(bill), "ready");
  // An old delivery group without a delivery man is still waiting.
  assert.equal(
    retailerDeliveryStatus({ ...bill, deliveryStatus: "pending" }),
    "ready",
  );
  assert.equal(
    retailerDeliveryStatus({
      ...bill,
      deliveryStatus: "pending",
      deliverymanId: "rider",
    }),
    "assigned",
  );
  assert.equal(
    retailerDeliveryStatus({
      ...bill,
      deliveryStatus: "pending",
      fulfillmentMode: "self_pickup",
    }),
    "ready",
  );
  assert.equal(
    retailerDeliveryStatus({ ...bill, deliveryStatus: "returned" }),
    "cancel_invoice",
  );
});

test("tracking follows the delivery man's trip", () => {
  assert.deepEqual(labels(retailerDeliveryTracking(bill, null)), [
    "✓ Ready",
    "· Assigned",
    "· Picked Up",
    "· Delivering",
    "· Delivered",
  ]);
  const onTheRoad = retailerDeliveryTracking(
    { ...bill, deliveryStatus: "out_for_delivery", deliverymanId: "rider" },
    { assignedAt: assigned, startedAt: left },
  );
  assert.deepEqual(labels(onTheRoad), [
    "✓ Ready",
    "✓ Assigned",
    "✓ Picked Up",
    "✓ Delivering",
    "· Delivered",
  ]);
  assert.deepEqual(onTheRoad[2]?.date, left);
});

test("a finished delivery keeps only the steps it went through", () => {
  const byTheShop = retailerDeliveryTracking(
    { ...bill, deliveryStatus: "delivered", deliveredAt: arrived },
    null,
  );
  assert.deepEqual(labels(byTheShop), ["✓ Ready", "✓ Delivered"]);
  assert.deepEqual(byTheShop[1]?.date, arrived);

  const failed = retailerDeliveryTracking(
    { ...bill, deliveryStatus: "failed", deliverymanId: "rider" },
    { assignedAt: assigned, startedAt: left },
    arrived,
  );
  assert.deepEqual(labels(failed).at(-1), "✓ Delivery Failed");
  assert.equal(failed.at(-1)?.tone, "danger");
  assert.equal(failed.length, 5);

  assert.deepEqual(
    labels(
      retailerDeliveryTracking({ ...bill, deliveryStatus: "returned" }, null),
    ),
    ["✓ Ready", "✓ Cancel Invoice"],
  );
});

test("a self pickup has two steps", () => {
  const pickup = {
    ...bill,
    deliveryStatus: "pending",
    fulfillmentMode: "self_pickup",
  };
  assert.deepEqual(labels(retailerDeliveryTracking(pickup, null)), [
    "✓ Ready",
    "· Picked Up",
  ]);
  assert.deepEqual(
    labels(
      retailerDeliveryTracking(
        { ...pickup, deliveryStatus: "delivered", deliveredAt: arrived },
        null,
      ),
    ),
    ["✓ Ready", "✓ Picked Up"],
  );
});
