import type { BuyerNotificationType } from "@bikalpo-project/db/schema";

export interface BuyerNotification {
  id: number;
  type: BuyerNotificationType;
  orderId: number;
  orderNumber: string;
  isOpenRequest: boolean;
  shopName: string | null;
}

/** What one notification says. */
export function buyerNotificationTitle({
  type,
  orderNumber,
  shopName,
}: Pick<BuyerNotification, "type" | "orderNumber" | "shopName">): string {
  const shop = shopName ?? "The shop";
  switch (type) {
    case "order_placed":
      return `Order ${orderNumber} is placed`;
    case "order_accepted":
      return `${shop} accepted ${orderNumber}`;
    case "order_changed":
      return `${shop} accepted ${orderNumber} with changes`;
    case "order_rejected":
      return `${shop} rejected ${orderNumber}`;
    case "order_cancelled":
      return `${orderNumber} is cancelled`;
    case "ready_for_pickup":
      return `${orderNumber} is ready for pickup at ${shopName ?? "the shop"}`;
    case "out_for_delivery":
      return `${orderNumber} is out for delivery`;
    case "order_delivered":
      return `${orderNumber} is delivered`;
    case "order_returned":
      return `${orderNumber} is returned`;
    case "open_order_sent":
      return `Open order ${orderNumber} is sent to nearby shops`;
    case "offer_received":
      return `${shop} sent an offer for ${orderNumber}`;
    case "no_offers":
      return `No shop sent an offer for ${orderNumber}`;
    case "offers_expired":
      return `Time to choose an offer for ${orderNumber} ran out`;
  }
}

/** The order, or the open order while no shop has it. */
export function buyerNotificationHref({
  isOpenRequest,
  orderId,
}: Pick<BuyerNotification, "isOpenRequest" | "orderId">) {
  return `/account/${isOpenRequest ? "open-orders" : "orders"}/${orderId}`;
}
