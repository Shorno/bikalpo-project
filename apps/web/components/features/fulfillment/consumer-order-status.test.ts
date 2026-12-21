import { describe, expect, test } from "bun:test";
import {
  consumerDeliveryState,
  consumerOrderStatus,
  isOpenConsumerInvoice,
  nextConsumerInvoiceStep,
} from "./consumer-order-status";

const invoice = (fulfillmentMode: string | null, deliveryStatus: string) => ({
  fulfillmentMode,
  deliveryStatus,
});

describe("consumerOrderStatus", () => {
  test("keeps the order's own status without an invoice", () => {
    expect(consumerOrderStatus("pending", null)).toBe("pending");
    expect(consumerOrderStatus("ready_for_dispatch", null)).toBe(
      "ready_for_dispatch",
    );
  });

  test("reads pickup and failed delivery from the invoice", () => {
    expect(
      consumerOrderStatus("invoiced", invoice("self_pickup", "pending")),
    ).toBe("ready_for_pickup");
    expect(
      consumerOrderStatus("delivered", invoice("self_pickup", "delivered")),
    ).toBe("picked_up");
    expect(
      consumerOrderStatus("processing", invoice("internal_delivery", "failed")),
    ).toBe("failed");
  });

  test("a returned order stays returned", () => {
    expect(
      consumerOrderStatus("returned", invoice("self_pickup", "returned")),
    ).toBe("returned");
  });
});

describe("nextConsumerInvoiceStep", () => {
  test("creates only once the order is approved", () => {
    expect(nextConsumerInvoiceStep("pending", null)).toBeNull();
    expect(nextConsumerInvoiceStep("cancelled", null)).toBeNull();
    expect(nextConsumerInvoiceStep("ready_for_dispatch", null)).toBe("create");
    expect(nextConsumerInvoiceStep("confirmed", null)).toBe("create");
  });

  test("an order with an invoice is never invoiced again", () => {
    for (const status of ["not_assigned", "delivered", "returned"]) {
      expect(
        nextConsumerInvoiceStep(
          "ready_for_dispatch",
          invoice("internal_delivery", status),
        ),
      ).not.toBe("create");
    }
  });

  test("pickup needs the code, delivery is completed directly", () => {
    expect(
      nextConsumerInvoiceStep("invoiced", invoice("self_pickup", "pending")),
    ).toBe("pickup");
    for (const status of [
      "not_assigned",
      "pending",
      "out_for_delivery",
      "failed",
    ]) {
      expect(
        nextConsumerInvoiceStep(
          "invoiced",
          invoice("internal_delivery", status),
        ),
      ).toBe("complete");
    }
    expect(
      nextConsumerInvoiceStep("invoiced", invoice(null, "not_assigned")),
    ).toBe("choose_mode");
  });

  test("nothing is left once it is delivered or returned", () => {
    for (const status of ["delivered", "returned"]) {
      const closed = invoice("internal_delivery", status);
      expect(isOpenConsumerInvoice(closed)).toBe(false);
      expect(nextConsumerInvoiceStep("delivered", closed)).toBeNull();
    }
  });
});

test("consumerDeliveryState names the rider when there is one", () => {
  expect(
    consumerDeliveryState(invoice("internal_delivery", "not_assigned")),
  ).toBe("Not sent out yet");
  expect(
    consumerDeliveryState(invoice("internal_delivery", "pending"), "Karim"),
  ).toBe("Assigned to Karim");
  expect(consumerDeliveryState(invoice("self_pickup", "pending"))).toBe(
    "Ready for pickup",
  );
});
