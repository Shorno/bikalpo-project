"use client";

import { useEffect, useState } from "react";
import {
  type DashboardPortal,
  useNotifications,
} from "@/components/dashboard/daybook/daybook-notifications";
import { NotificationList } from "@/components/dashboard/daybook/notification-list";
import {
  NotificationMessage,
  NotificationPopover,
} from "@/components/shared/notification-popover";

const seenKey = (portal: DashboardPortal) =>
  `bikalpo:notifications-seen:${portal}`;

/**
 * The header bell, on every dashboard page (client 2026-12-21). In-app only.
 * What was seen is remembered per device.
 */
export function NotificationBell({ portal }: { portal: DashboardPortal }) {
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState<number | null>(null);
  const notifications = useNotifications();
  const items = notifications.data ?? [];

  useEffect(() => {
    setSeenAt(Number(window.localStorage.getItem(seenKey(portal))) || 0);
  }, [portal]);

  const unseen =
    seenAt === null
      ? 0
      : items.filter((item) => new Date(item.at).getTime() > seenAt).length;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    // Marked as seen on closing, so the new ones stay bold while reading.
    if (!next && items[0]) {
      const latest = new Date(items[0].at).getTime();
      window.localStorage.setItem(seenKey(portal), String(latest));
      setSeenAt(latest);
    }
  };

  return (
    <NotificationPopover
      onOpenChange={changeOpen}
      open={open}
      unread={unseen}
    >
      {items.length > 0 ? (
        <NotificationList
          items={items}
          onOpen={() => changeOpen(false)}
          portal={portal}
          seenAt={seenAt ?? undefined}
        />
      ) : (
        <NotificationMessage>
          {notifications.isPending
            ? "Loading…"
            : notifications.isError
              ? "Could not load notifications."
              : "Nothing new in the last 30 days."}
        </NotificationMessage>
      )}
    </NotificationPopover>
  );
}
