import assert from "node:assert/strict";
import test from "node:test";
import {
  isPurchaseOrderPartiallyInvoiced,
  purchaseOrderAwaitsEditApproval,
  purchaseOrderStage,
  purchaseOrderTracking,
} from "./purchase-order-stage";

test("order statuses map onto the five purchase order stages", () => {
  assert.equal(purchaseOrderStage("pending"), "submitted");
  assert.equal(purchaseOrderStage("approved"), "accepted");
  assert.equal(purchaseOrderStage("confirmed"), "accepted");
  assert.equal(purchaseOrderStage("ready_for_dispatch"), "accepted");
  assert.equal(purchaseOrderStage("invoiced"), "invoiced");
  assert.equal(purchaseOrderStage("partially_invoiced"), "invoiced");
  assert.equal(purchaseOrderStage("processing"), "delivering");
  assert.equal(purchaseOrderStage("delivered"), "delivered");
});

test("cancelled and returned orders have no stage", () => {
  assert.equal(purchaseOrderStage("cancelled"), null);
  assert.equal(purchaseOrderStage("returned"), null);
});

test("an invoiced order is delivering once an invoice is out or delivered", () => {
  assert.equal(
    purchaseOrderStage("invoiced", [{ deliveryStatus: "not_assigned" }]),
    "invoiced",
  );
  assert.equal(
    purchaseOrderStage("invoiced", [
      { deliveryStatus: "delivered" },
      { deliveryStatus: "not_assigned" },
    ]),
    "delivering",
  );
  assert.equal(
    purchaseOrderStage("partially_invoiced", [
      { deliveryStatus: "out_for_delivery" },
    ]),
    "delivering",
  );
});

test("tracking marks an edited acceptance; Delivered has no partial state", () => {
  const steps = purchaseOrderTracking(
    {
      status: "invoiced",
      createdAt: "2026-03-25T09:10:00Z",
      confirmedAt: "2026-03-25T15:06:00Z",
      modifiedByWarehouseAt: "2026-03-25T14:00:00Z",
      modificationAcceptedAt: "2026-03-25T15:06:00Z",
    },
    [
      {
        createdAt: "2026-03-26T11:40:00Z",
        deliveryStatus: "delivered",
        deliveredAt: "2026-03-27T15:06:00Z",
      },
      { createdAt: "2026-03-26T11:45:00Z", deliveryStatus: "not_assigned" },
    ],
  );

  assert.deepEqual(
    steps.map((step) => [step.key, step.label, step.completed]),
    [
      ["submitted", "Submitted", true],
      ["accepted", "Accepted (Edited)", true],
      ["invoiced", "Invoiced", true],
      ["delivering", "Delivering", true],
      ["delivered", "Delivered", false],
    ],
  );
  assert.equal(steps[1]?.tone, "warning");
  assert.equal(steps[2]?.date?.toISOString(), "2026-03-26T11:40:00.000Z");
  assert.equal(steps[3]?.date?.toISOString(), "2026-03-27T15:06:00.000Z");
  // The second invoice is still to go, so no delivered time yet.
  assert.equal(steps[4]?.date, null);
});

test("a partly invoiced order reads Invoiced (Partial)", () => {
  const steps = purchaseOrderTracking(
    { status: "partially_invoiced", createdAt: "2026-03-25T09:10:00Z" },
    [{ createdAt: "2026-03-26T11:40:00Z", deliveryStatus: "not_assigned" }],
  );
  assert.equal(steps[2]?.label, "Invoiced (Partial)");
  assert.equal(steps[2]?.completed, true);
  assert.equal(steps[2]?.tone, "warning");
  assert.equal(steps[3]?.completed, false);
  assert.equal(isPurchaseOrderPartiallyInvoiced("partially_invoiced"), true);
  assert.equal(isPurchaseOrderPartiallyInvoiced("invoiced"), false);
  assert.equal(
    purchaseOrderTracking({ status: "invoiced", createdAt: null })[2]?.label,
    "Invoiced",
  );
});

test("a pending edit waits for the retailer's approval", () => {
  const order = {
    status: "pending",
    createdAt: "2026-03-25T09:10:00Z",
    modifiedByWarehouseAt: "2026-03-25T14:00:00Z",
  };
  assert.equal(purchaseOrderAwaitsEditApproval(order), true);
  assert.equal(purchaseOrderStage(order.status), "submitted");
  assert.equal(
    purchaseOrderAwaitsEditApproval({
      ...order,
      modificationAcceptedAt: "2026-03-25T15:00:00Z",
      status: "ready_for_dispatch",
    }),
    false,
  );
});
