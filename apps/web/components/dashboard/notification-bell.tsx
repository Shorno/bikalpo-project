"use client";

import { BellIcon } from "lucide-react";
import { useEffect, useState } from "react";
import {
  type DashboardPortal,
  useNotifications,
} from "@/components/dashboard/daybook/daybook-notifications";
import { NotificationList } from "@/components/dashboard/daybook/notification-list";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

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
    <Popover onOpenChange={changeOpen} open={open}>
      <PopoverTrigger asChild>
        <Button
          aria-label={
            unseen > 0 ? `Notifications, ${unseen} new` : "Notifications"
          }
          className="relative"
          size="icon"
          variant="ghost"
        >
          <BellIcon className="size-5" />
          {unseen > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 font-medium text-[10px] text-white tabular-nums">
              {unseen > 9 ? "9+" : unseen}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0"
      >
        <p className="border-b px-4 py-2.5 font-semibold text-sm">
          Notifications
        </p>
        <div className="max-h-[min(26rem,60vh)] overflow-y-auto">
          {items.length > 0 ? (
            <NotificationList
              items={items}
              onOpen={() => changeOpen(false)}
              portal={portal}
              seenAt={seenAt ?? undefined}
            />
          ) : (
            <p className="px-4 py-6 text-center text-muted-foreground text-sm">
              {notifications.isPending
                ? "Loading…"
                : notifications.isError
                  ? "Could not load notifications."
                  : "Nothing new in the last 30 days."}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
