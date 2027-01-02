"use client";

import { useEffect, useState } from "react";
import {
  NotificationMessage,
  NotificationPopover,
} from "@/components/shared/notification-popover";
import { useBuyerNotifications } from "@/hooks/use-buyer-notifications";
import { authClient } from "@/lib/auth-client";
import { BuyerNotificationRow } from "./buyer-notification-row";

/**
 * The bell, for a signed-in consumer only. `onlyNew` is the floating one:
 * there only while something is unread.
 */
export function BuyerNotificationBell({ onlyNew }: { onlyNew?: boolean }) {
  const { data: session } = authClient.useSession();
  // Known in the browser only, so the first render matches the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return mounted && session?.user.role === "consumer" ? (
    <Bell onlyNew={onlyNew} />
  ) : null;
}

function Bell({ onlyNew }: { onlyNew?: boolean }) {
  const [open, setOpen] = useState(false);
  const { query, markRead } = useBuyerNotifications();
  const { items = [], unread = 0 } = query.data ?? {};

  const changeOpen = (next: boolean) => {
    setOpen(next);
    // Read on closing, so the new ones stay bold while the list is open.
    if (!next && unread > 0 && items[0]) markRead(items[0].id);
  };

  if (onlyNew && unread === 0 && !open) return null;
  return (
    <NotificationPopover onOpenChange={changeOpen} open={open} unread={unread}>
      {items.length > 0 ? (
        <ul className="divide-y">
          {items.map((item) => (
            <BuyerNotificationRow
              item={item}
              key={item.id}
              onOpen={() => changeOpen(false)}
            />
          ))}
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
