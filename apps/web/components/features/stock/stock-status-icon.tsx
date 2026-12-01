import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { STOCK_STATUS_LABELS, type StockStatus } from "./realtime-stock-model";

/**
 * Client, 2026-11-28 meeting: fully green, fully yellow and fully red
 * circles for In Stock, Low Stock and Out of Stock; ⚠ for Expired.
 */
const STATUS_STYLE: Record<StockStatus, { className: string; badge: string }> =
  {
    in_stock: {
      className: "bg-emerald-500 dark:bg-emerald-400",
      badge:
        "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300",
    },
    low_stock: {
      className: "bg-amber-400 dark:bg-amber-300",
      badge:
        "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300",
    },
    out_of_stock: {
      className: "bg-red-600 dark:bg-red-500",
      badge:
        "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
    },
    expired: {
      className: "text-orange-600 dark:text-orange-400",
      badge:
        "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900 dark:bg-orange-950 dark:text-orange-300",
    },
  };

/** The solid circle, or ⚠ for expired, at the given size. */
function StatusMark({
  status,
  className,
}: {
  status: StockStatus;
  className?: string;
}) {
  const color = STATUS_STYLE[status].className;
  if (status === "expired") {
    return (
      <TriangleAlert aria-hidden="true" className={cn(color, className)} />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn("flex items-center justify-center", className)}
    >
      <span className={cn("size-[70%] rounded-full", color)} />
    </span>
  );
}

/** Solid green, yellow or red circle, or ⚠ expired, labelled for screen readers. */
export function StockStatusIcon({
  status,
  className,
}: {
  status: StockStatus;
  className?: string;
}) {
  const label = STOCK_STATUS_LABELS[status];
  return (
    <span title={label} className="inline-flex shrink-0">
      <StatusMark status={status} className={cn("size-5", className)} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The status as a labelled pill, for the product stock page. */
export function StockStatusBadge({ status }: { status: StockStatus }) {
  const { badge } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        badge,
      )}
    >
      <StatusMark status={status} className="size-3.5" />
      {STOCK_STATUS_LABELS[status]}
    </span>
  );
}
