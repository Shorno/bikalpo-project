"use client";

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
import { useEffect, useState } from "react";
import {
  NotificationMessage,
  NotificationPopover,
  NotificationRow,
} from "@/components/shared/notification-popover";
import { useBuyerNotifications } from "@/hooks/use-buyer-notifications";
import { authClient } from "@/lib/auth-client";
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

/** The header's bell, for a signed-in consumer only. */
export function BuyerNotificationBell() {
  const { data: session } = authClient.useSession();
  // Known in the browser only, so the first render matches the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return mounted && session?.user.role === "consumer" ? <Bell /> : null;
}

function Bell() {
  const [open, setOpen] = useState(false);
  const { query, markRead } = useBuyerNotifications();
  const { items = [], unread = 0 } = query.data ?? {};

  const changeOpen = (next: boolean) => {
    setOpen(next);
    // Read on closing, so the new ones stay bold while the list is open.
    if (!next && unread > 0 && items[0]) markRead(items[0].id);
  };

  return (
    <NotificationPopover
      onOpenChange={changeOpen}
      open={open}
      unread={unread}
    >
      {items.length > 0 ? (
        <ul className="divide-y">
          {items.map((item) => {
            const [icon, iconClassName] = icons[item.type];
            return (
              <NotificationRow
                at={item.at}
                href={buyerNotificationHref(item)}
                icon={icon}
                iconClassName={iconClassName}
                isNew={!item.isRead}
                key={item.id}
                onOpen={() => changeOpen(false)}
                title={buyerNotificationTitle(item)}
              />
            );
          })}
        </ul>
      ) : (
        <NotificationMessage>
          {query.isPending
            ? "Loading…"
            : query.isError
              ? "Could not load notifications."
              : "No notifications yet."}
        </NotificationMessage>
      )}
    </NotificationPopover>
  );
}
