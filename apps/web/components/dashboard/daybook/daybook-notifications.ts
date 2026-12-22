"use client";

import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/utils/orpc";

export type DashboardPortal = "retailer" | "warehouse";

export const portalBasePath = (portal: DashboardPortal) =>
  portal === "warehouse" ? "/warehouse/dashboard" : "/dashboard";

/** What other people did: the Daybook's Notification box and the header bell. */
export function useNotifications() {
  return useQuery(
    orpc.daybook.getNotifications.queryOptions({
      refetchInterval: 60_000,
      retry: 1,
      staleTime: 30_000,
    }),
  );
}

export type NotificationItem = NonNullable<
  ReturnType<typeof useNotifications>["data"]
>[number];

/** Where a notification opens. */
export function notificationHref(
  item: Pick<NotificationItem, "target" | "targetId">,
  portal: DashboardPortal,
) {
  const base = portalBasePath(portal);
  const isWarehouse = portal === "warehouse";
  switch (item.target) {
    case "sales_order":
      return `${base}/${isWarehouse ? "order-management" : "incoming-orders"}/${item.targetId}`;
    case "purchase_order":
      return `${base}/${isWarehouse ? "purchases" : "orders"}/${item.targetId}`;
    case "sales_return":
      return `${base}/sales-returns`;
    case "purchase_return":
      return `${base}/purchase-returns`;
    case "estimate_received":
      return isWarehouse
        ? `${base}/estimates/received`
        : `${base}/estimates/${item.targetId}`;
    case "estimate_sent":
      return `${base}/estimates/${item.targetId}`;
  }
}

/** Whole taka as they are, anything else with both decimals. */
export const taka = (value: number) =>
  `৳${value.toLocaleString("en-BD", {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  })}`;

const TIME_ZONE = "Asia/Dhaka";

export const clockTime = (value: Date | string) =>
  new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(new Date(value));

const dayKey = (value: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(value);

/** "9:40 AM" today, "21 Dec" before that. */
export function shortWhen(value: Date | string) {
  const date = new Date(value);
  if (dayKey(date) === dayKey(new Date())) return clockTime(date);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: TIME_ZONE,
  }).format(date);
}
