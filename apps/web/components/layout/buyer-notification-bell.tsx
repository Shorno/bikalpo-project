"use client";

import { X } from "lucide-react";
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
 * there only while something is unread, with a cross that hides it until the
 * next new notification (client 2027-01-02).
 */
export function BuyerNotificationBell({ onlyNew }: { onlyNew?: boolean }) {
  const { data: session } = authClient.useSession();
  // Known in the browser only, so the first render matches the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return mounted && session?.user.role === "consumer" ? (
    <Bell
      // Another account on this device has its own hidden mark.
      key={session.user.id}
      onlyNew={onlyNew}
      userId={session.user.id}
    />
  ) : null;
}

const hiddenKey = (userId: string) => `bikalpo:bell-hidden:${userId}`;

function Bell({ onlyNew, userId }: { onlyNew?: boolean; userId: string }) {
  const [open, setOpen] = useState(false);
  /** The newest notification when the floating bell was hidden. */
  const [hiddenUpTo, setHiddenUpTo] = useState(
    () => Number(window.localStorage.getItem(hiddenKey(userId))) || 0,
  );
  const { query, markRead } = useBuyerNotifications();
  const { items = [], unread = 0 } = query.data ?? {};

  const changeOpen = (next: boolean) => {
    setOpen(next);
    // Read on closing, so the new ones stay bold while the list is open.
    if (!next && unread > 0 && items[0]) markRead(items[0].id);
  };

  // Nothing is read by this: the header's bell keeps its count.
  const hide = () => {
    if (!items[0]) return;
    window.localStorage.setItem(hiddenKey(userId), String(items[0].id));
    setHiddenUpTo(items[0].id);
  };

  const hasNew = unread > 0 && (items[0]?.id ?? 0) > hiddenUpTo;
  if (onlyNew && !hasNew && !open) return null;

  const bell = (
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
  if (!onlyNew) return bell;
  return (
    <div className="relative">
      {bell}
      <button
        type="button"
        data-hide=""
        aria-label="Hide the notification icon"
        // The invisible edge makes it easier to tap.
        className="absolute -top-2 -left-2 flex size-6 items-center justify-center text-muted-foreground after:absolute after:-top-2.5 after:-left-2.5 after:right-0 after:bottom-0 hover:text-foreground"
        onClick={hide}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
