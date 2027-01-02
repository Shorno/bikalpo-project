import assert from "node:assert/strict";
import test from "node:test";
import { buildConsumerOrderJourney } from "./consumer-order-journey";

const placedAt = new Date("2026-07-19T08:00:00.000Z");
const WITHOUT_TRIP = ["placed", "confirmed", "preparing", "delivered"];
const WITH_TRIP = [
  "placed",
  "confirmed",
  "preparing",
  "out_for_delivery",
  "delivered",
];
const stepKeys = (journey: ReturnType<typeof buildConsumerOrderJourney>) =>
  journey.steps.map((step) => step.key);

test("a pending consumer order exposes only the placed milestone", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "pending",
      createdAt: placedAt,
    },
  });

  assert.equal(journey.phase, "placed");
  assert.deepEqual(
    journey.steps.map(({ key, state }) => ({ key, state })),
    [
      { key: "placed", state: "current" },
      { key: "confirmed", state: "upcoming" },
      { key: "preparing", state: "upcoming" },
      { key: "delivered", state: "upcoming" },
    ],
  );
  assert.equal(journey.delivery.otp, null);
});

test("retailer confirmation advances the consumer to store confirmed", () => {
  const confirmedAt = new Date("2026-07-19T08:15:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "ready_for_dispatch",
      createdAt: placedAt,
      confirmedAt,
      readyAt: confirmedAt,
    },
  });

  assert.equal(journey.phase, "confirmed");
  assert.deepEqual(
    journey.steps.map(({ state }) => state),
    ["complete", "current", "upcoming", "upcoming"],
  );
  assert.equal(journey.steps[1]?.completedAt, confirmedAt);
});

test("an invoiced order with an assigned rider stays in preparing", () => {
  const invoiceAt = new Date("2026-07-19T08:25:00.000Z");
  const assignedAt = new Date("2026-07-19T08:35:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "invoiced",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      riderName: "Amin",
      riderPhone: "01700000000",
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: invoiceAt,
        deliveryStatus: "pending",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "assigned",
        invoiceStatus: "pending",
        assignedAt,
        startedAt: null,
        deliveredAt: null,
        deliveryOtp: null,
      },
    ],
  });

  assert.equal(journey.phase, "preparing");
  assert.deepEqual(journey.invoice, {
    id: 11,
    invoiceNumber: "INV-2026-0011",
    createdAt: invoiceAt,
  });
  assert.equal(journey.delivery.status, "assigned");
  assert.equal(journey.delivery.riderName, "Amin");
  assert.equal(journey.delivery.otp, null);
  assert.deepEqual(stepKeys(journey), WITH_TRIP);
});

test("only an active delivery exposes the OTP and out-for-delivery phase", () => {
  const startedAt = new Date("2026-07-19T09:00:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "processing",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: startedAt,
      riderName: "Amin",
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "out_for_delivery",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "out_for_delivery",
        invoiceStatus: "pending",
        assignedAt: new Date("2026-07-19T08:35:00.000Z"),
        startedAt,
        deliveryOtp: "4821",
      },
    ],
  });

  assert.equal(journey.phase, "out_for_delivery");
  assert.equal(journey.delivery.otp, "4821");
  assert.equal(journey.steps[3]?.completedAt, startedAt);
});

test("a retailer self-pickup invoice exposes pickup readiness, code, and location", () => {
  const invoiceAt = new Date("2026-07-19T08:25:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "invoiced",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: invoiceAt,
        deliveryStatus: "pending",
        fulfillmentMode: "self_pickup",
        completionOtp: "4821",
        completionOtpVerifiedAt: null,
        deliveredAt: null,
      },
    ],
    pickupLocation: {
      name: "Corner Shop",
      address: "12 Main Road",
      phone: "01700000000",
    },
  });

  assert.equal(journey.fulfillmentMode, "self_pickup");
  assert.equal(journey.phase, "out_for_delivery");
  assert.deepEqual(
    journey.steps.map(({ key, state }) => [key, state]),
    [
      ["placed", "complete"],
      ["confirmed", "complete"],
      ["preparing", "complete"],
      ["delivered", "upcoming"],
    ],
  );
  assert.equal(journey.delivery.status, "ready_for_pickup");
  assert.equal(journey.delivery.mode, "self_pickup");
  assert.equal(journey.delivery.otp, "4821");
  assert.deepEqual(journey.pickupLocation, {
    name: "Corner Shop",
    address: "12 Main Road",
    phone: "01700000000",
  });
});

test("completed retailer self pickup hides the code and marks the final journey step", () => {
  const completedAt = new Date("2026-07-19T09:00:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "delivered",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      deliveredAt: completedAt,
      receivedAt: completedAt,
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "delivered",
        fulfillmentMode: "self_pickup",
        completionOtp: "4821",
        completionOtpVerifiedAt: completedAt,
        deliveredAt: completedAt,
      },
    ],
  });

  assert.equal(journey.fulfillmentMode, "self_pickup");
  assert.equal(journey.phase, "delivered");
  assert.equal(journey.delivery.status, "delivered");
  assert.equal(journey.delivery.otp, null);
  assert.deepEqual(stepKeys(journey), WITHOUT_TRIP);
  assert.equal(journey.steps[3]?.state, "current");
});

test("OTP-completed delivery marks the consumer journey delivered and hides the code", () => {
  const deliveredAt = new Date("2026-07-19T09:40:00.000Z");
  const journey = buildConsumerOrderJourney({
    order: {
      status: "delivered",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: new Date("2026-07-19T09:00:00.000Z"),
      deliveredAt,
      receivedAt: deliveredAt,
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "delivered",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "completed",
        invoiceStatus: "delivered",
        assignedAt: new Date("2026-07-19T08:35:00.000Z"),
        startedAt: new Date("2026-07-19T09:00:00.000Z"),
        deliveredAt,
        deliveryOtp: "4821",
      },
    ],
  });

  assert.equal(journey.phase, "delivered");
  assert.deepEqual(
    journey.steps.map(({ state }) => state),
    ["complete", "complete", "complete", "complete", "current"],
  );
  assert.equal(journey.steps[4]?.completedAt, deliveredAt);
  assert.equal(journey.delivery.otp, null);
});

test("a failed delivery reports an issue without inventing delivery completion", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "processing",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: new Date("2026-07-19T09:00:00.000Z"),
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "failed",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "partial",
        invoiceStatus: "failed",
        startedAt: new Date("2026-07-19T09:00:00.000Z"),
        deliveryOtp: "4821",
      },
    ],
  });

  assert.equal(journey.phase, "delivery_issue");
  assert.deepEqual(stepKeys(journey), WITH_TRIP);
  assert.notEqual(journey.steps[4]?.state, "complete");
  assert.equal(journey.delivery.otp, null);
});

test("a retry clears the consumer issue when the current invoice is preparing again", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "invoiced",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "not_assigned",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "partial",
        invoiceStatus: "failed",
        startedAt: new Date("2026-07-19T09:00:00.000Z"),
        deliveryOtp: "4821",
      },
    ],
  });

  assert.equal(journey.phase, "preparing");
  assert.equal(journey.delivery.status, null);
  assert.equal(journey.delivery.startedAt, null);
  assert.equal(journey.delivery.otp, null);
});

test("a legacy processing row without dispatch facts remains in preparing", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "processing",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: null,
    },
  });

  assert.equal(journey.phase, "preparing");
  assert.equal(journey.invoice, null);
  assert.equal(journey.delivery.otp, null);
});

test("a cancelled order preserves real milestones without advancing the journey", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "cancelled",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      cancelledAt: new Date("2026-07-19T08:20:00.000Z"),
    },
  });

  assert.equal(journey.phase, "cancelled");
  assert.deepEqual(
    journey.steps.map(({ state }) => state),
    ["complete", "complete", "upcoming", "upcoming"],
  );
  assert.equal(journey.delivery.otp, null);
});

test("a returned order is terminal without pretending it was delivered", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "returned",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: new Date("2026-07-19T09:00:00.000Z"),
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "returned",
      },
    ],
    deliveryLinks: [
      {
        invoiceId: 11,
        groupStatus: "completed",
        invoiceStatus: "returned",
        startedAt: new Date("2026-07-19T09:00:00.000Z"),
        deliveryOtp: "4821",
      },
    ],
  });

  assert.equal(journey.phase, "returned");
  assert.deepEqual(
    journey.steps.map(({ state }) => state),
    ["complete", "complete", "complete", "complete", "upcoming"],
  );
  assert.equal(journey.delivery.otp, null);
});

/** Handed over with the shop's own Order Complete, which fills shippedAt. */
function handedOverByShop(
  deliveryLinks: Parameters<
    typeof buildConsumerOrderJourney
  >[0]["deliveryLinks"] = [],
) {
  const deliveredAt = new Date("2026-07-19T09:40:00.000Z");
  return buildConsumerOrderJourney({
    order: {
      status: "delivered",
      createdAt: placedAt,
      confirmedAt: new Date("2026-07-19T08:15:00.000Z"),
      shippedAt: deliveredAt,
      deliveredAt,
      receivedAt: deliveredAt,
      riderName: deliveryLinks.length ? "Amin" : null,
    },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: new Date("2026-07-19T08:25:00.000Z"),
        deliveryStatus: "delivered",
        fulfillmentMode: "internal_delivery",
      },
    ],
    deliveryLinks,
  });
}

test("an order the shop hands over itself has no out-for-delivery step", () => {
  const journey = handedOverByShop();
  assert.equal(journey.phase, "delivered");
  assert.deepEqual(
    journey.steps.map(({ key, state }) => [key, state]),
    [
      ["placed", "complete"],
      ["confirmed", "complete"],
      ["preparing", "complete"],
      ["delivered", "current"],
    ],
  );
});

test("a delivery man who never left does not add the step either", () => {
  const journey = handedOverByShop([
    {
      invoiceId: 11,
      groupStatus: "completed",
      invoiceStatus: "delivered",
      assignedAt: new Date("2026-07-19T08:35:00.000Z"),
      startedAt: null,
    },
  ]);
  assert.deepEqual(stepKeys(journey), WITHOUT_TRIP);
});

test("an order cancelled before any trip is returned without the step", () => {
  const journey = buildConsumerOrderJourney({
    order: { status: "returned", createdAt: placedAt },
    invoices: [
      {
        id: 11,
        invoiceNumber: "INV-2026-0011",
        createdAt: placedAt,
        deliveryStatus: "returned",
        fulfillmentMode: "internal_delivery",
      },
    ],
  });
  assert.equal(journey.phase, "returned");
  assert.deepEqual(stepKeys(journey), WITHOUT_TRIP);
});

test("a pickup chosen at checkout is a pickup before its invoice", () => {
  const journey = buildConsumerOrderJourney({
    order: {
      status: "pending",
      createdAt: placedAt,
      deliveryMode: "self_pickup",
    },
  });
  assert.equal(journey.fulfillmentMode, "self_pickup");
  assert.equal(journey.phase, "placed");
  assert.deepEqual(stepKeys(journey), WITHOUT_TRIP);
});

test("a shop's own delivery shows its code until the order is over", () => {
  const codeWhen = (status: string, deliveryStatus: string) =>
    buildConsumerOrderJourney({
      order: { status, createdAt: placedAt },
      invoices: [
        {
          id: 11,
          invoiceNumber: "INV-2026-0011",
          createdAt: placedAt,
          deliveryStatus,
          fulfillmentMode: "internal_delivery",
          completionOtp: "4821",
        },
      ],
    }).delivery.otp;
  assert.equal(codeWhen("invoiced", "not_assigned"), "4821");
  assert.equal(codeWhen("delivered", "delivered"), null);
  assert.equal(codeWhen("returned", "returned"), null);
});
