import type { orpc } from "@/utils/orpc";

export type DeliveryOrder = Awaited<
  ReturnType<typeof orpc.shopOwner.getDeliveryOrder.call>
>;
export type DeliveryStatus = DeliveryOrder["invoice"]["status"];

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  ready: "Ready",
  assigned: "Assigned",
  delivering: "Delivering",
  delivered: "Delivered",
  failed: "Delivery Failed",
  cancel_invoice: "Cancel Invoice",
};

/** The same names as the Delivery Mode on the order. */
export function deliveryModeLabel(mode: string | null) {
  if (mode === "self_pickup") return "Self Pickup";
  return mode ? "Internal Delivery" : "Not chosen yet";
}
