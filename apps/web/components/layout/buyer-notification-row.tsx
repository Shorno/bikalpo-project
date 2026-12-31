import {
  CircleCheckIcon,
  CircleXIcon,
  type LucideIcon,
  PackageCheckIcon,
  ShoppingBagIcon,
  StoreIcon,
  TagIcon,
  TruckIcon,
  Undo2Icon,
} from "lucide-react";
import { NotificationRow } from "@/components/shared/notification-popover";
import {
  type BuyerNotification,
  buyerNotificationHref,
  buyerNotificationTitle,
} from "@/lib/buyer-notifications";

const icons: Record<BuyerNotification["type"], [LucideIcon, string]> = {
  order_placed: [ShoppingBagIcon, "text-primary"],
  order_accepted: [CircleCheckIcon, "text-emerald-700"],
  order_changed: [CircleCheckIcon, "text-amber-700"],
  order_rejected: [CircleXIcon, "text-destructive"],
  order_cancelled: [CircleXIcon, "text-destructive"],
  ready_for_pickup: [StoreIcon, "text-foreground"],
  out_for_delivery: [TruckIcon, "text-foreground"],
  order_delivered: [PackageCheckIcon, "text-emerald-700"],
  order_returned: [Undo2Icon, "text-amber-700"],
  open_order_sent: [ShoppingBagIcon, "text-primary"],
  offer_received: [TagIcon, "text-emerald-700"],
  no_offers: [CircleXIcon, "text-destructive"],
  offers_expired: [CircleXIcon, "text-destructive"],
};

/** One notification of a buyer, in the bell's list and on the dashboard. */
export function BuyerNotificationRow({
  item,
  onOpen,
}: {
  item: BuyerNotification & { at: Date | string; isRead: boolean };
  onOpen?: () => void;
}) {
  const [icon, iconClassName] = icons[item.type];
  return (
    <NotificationRow
      at={item.at}
      href={buyerNotificationHref(item)}
      icon={icon}
      iconClassName={iconClassName}
      isNew={!item.isRead}
      onOpen={onOpen}
      title={buyerNotificationTitle(item)}
    />
  );
}
