/** The parts of a consumer invoice that say where the order stands. */
export type ConsumerInvoiceState = {
  fulfillmentMode: string | null;
  deliveryStatus: string | null;
};

/**
 * The status shown for a consumer order, on the Order List and on the order:
 * the order's own, unless its one invoice says more (waiting to be picked up,
 * picked up, or a delivery the rider could not make).
 */
export function consumerOrderStatus(
  orderStatus: string,
  invoice: ConsumerInvoiceState | null | undefined,
) {
  if (["returned", "cancelled"].includes(orderStatus)) return orderStatus;
  if (invoice?.fulfillmentMode === "self_pickup") {
    if (invoice.deliveryStatus === "pending") return "ready_for_pickup";
    if (invoice.deliveryStatus === "delivered") return "picked_up";
  }
  if (invoice?.deliveryStatus === "failed") return "failed";
  return orderStatus;
}

/** Not handed over and not returned: it can still be completed or cancelled. */
export function isOpenConsumerInvoice(
  invoice: ConsumerInvoiceState | null | undefined,
) {
  return (
    !!invoice &&
    !["delivered", "returned"].includes(invoice.deliveryStatus ?? "")
  );
}

/** What the owner does next with the order's invoice. */
export type ConsumerInvoiceStep =
  | "create"
  | "choose_mode"
  | "pickup"
  | "complete";

export function nextConsumerInvoiceStep(
  orderStatus: string,
  invoice: ConsumerInvoiceState | null | undefined,
): ConsumerInvoiceStep | null {
  if (!invoice) {
    return ["confirmed", "ready_for_dispatch"].includes(orderStatus)
      ? "create"
      : null;
  }
  if (!isOpenConsumerInvoice(invoice)) return null;
  // Older invoices were made before Delivery or Self Pickup was chosen.
  if (!invoice.fulfillmentMode) return "choose_mode";
  return invoice.fulfillmentMode === "self_pickup" ? "pickup" : "complete";
}

/** Where the invoice's goods are, in plain words. */
export function consumerDeliveryState(
  invoice: ConsumerInvoiceState,
  riderName?: string | null,
) {
  const pickup = invoice.fulfillmentMode === "self_pickup";
  const rider = riderName ? ` (${riderName})` : "";
  switch (invoice.deliveryStatus) {
    case "delivered":
      return pickup ? "Picked up" : "Delivered";
    case "returned":
      return "Returned";
    case "failed":
      return `Delivery failed${rider}`;
    case "out_for_delivery":
      return `Out for delivery${rider}`;
    case "pending":
      if (pickup) return "Ready for pickup";
      return riderName ? `Assigned to ${riderName}` : "In a delivery group";
    default:
      return invoice.fulfillmentMode
        ? "Not sent out yet"
        : "Delivery or pickup not chosen";
  }
}
