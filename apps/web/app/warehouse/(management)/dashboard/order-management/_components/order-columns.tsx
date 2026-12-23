"use client";

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  PackageCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Types ───────────────────────────────────────────────── */

export type OrderRow = {
  id: number;
  orderNumber: string;
  customerName: string;
  shippingPhone: string;
  createdAt: string | Date;
  total: string | number;
  status: string;
  /** Who cancelled (client rules 2026-12-20); null on older orders. */
  cancelKind?: string | null;
  /** Submitted … Delivered, as the order's own page shows it. */
  stage?: string | null;
  itemCount: number;
  /** Units ordered (edited quantity where the wholesaler changed it). */
  quantity: number;
  firstItemName: string | null;
  requiresBuyerAcceptance?: boolean;
  invoicePrepared?: boolean;
  invoiceDeliveryStatus?: string | null;
  invoiceFulfillmentMode?: string | null;
  deliveryGroupStatus?: string | null;
  deliverymanId?: string | null;
  readyAt?: string | Date | null;
  packingStartedAt?: string | Date | null;
  shippingArea?: string | null;
  shippingCity?: string | null;
  orderSource?: string | null;
  /** Direct, Salesman, Estimate or Pre-order (client rule, from the API). */
  type: string;
  // future fields for other sources
  salesmanName?: string | null;
  estimateId?: string | null;
  advancePaid?: number | null;
  balanceDue?: number | null;
  expectedDeliveryDate?: string | Date | null;
};

/* ── Helpers ──────────────────────────────────────────────── */

function statusBadge(order: OrderRow) {
  // The customer's cancel before Accept is "Cancelled", after Accept
  // "Cancel Order"; only the wholesaler's own refusal reads "Rejected".
  if (order.status === "cancelled" && order.cancelKind === "cancelled")
    return {
      label: "Cancelled",
      className: "border-zinc-200 bg-zinc-50 text-zinc-600",
      icon: XCircle,
    };
  if (order.status === "cancelled" && order.cancelKind === "cancel_order")
    return {
      label: "Cancel Order",
      className: "border-red-200 bg-red-50 text-red-700",
      icon: XCircle,
    };
  if (order.status === "cancelled")
    return {
      label: "Rejected",
      className: "border-red-200 bg-red-50 text-red-700",
      icon: XCircle,
    };
  if (order.requiresBuyerAcceptance)
    return {
      label: "Buyer review",
      className: "border-orange-200 bg-orange-50 text-orange-700",
      icon: AlertCircle,
    };
  // One invoice delivered, another still to go.
  if (
    order.stage === "delivering" &&
    (order.status === "invoiced" || order.status === "partially_invoiced")
  )
    return {
      label: "Delivering",
      className: "border-blue-200 bg-blue-50 text-blue-700",
      icon: Truck,
    };
  if (
    order.status === "delivered" ||
    order.invoiceDeliveryStatus === "delivered" ||
    order.deliveryGroupStatus === "completed"
  )
    return {
      label: "Delivered",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
    };
  if (order.status === "invoiced")
    return {
      label: "Invoiced",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: FileText,
    };
  if (order.status === "partially_invoiced")
    return {
      label: "Invoiced (Partial)",
      className: "border-amber-200 bg-amber-50 text-amber-700",
      icon: FileText,
    };
  if (order.status === "ready_for_dispatch")
    return {
      label: "Ready for Invoice",
      className: "border-violet-200 bg-violet-50 text-violet-700",
      icon: PackageCheck,
    };
  if (order.status === "approved")
    return {
      label: "Approved",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
    };
  if (
    order.invoiceFulfillmentMode === "self_pickup" &&
    order.invoiceDeliveryStatus !== "delivered"
  )
    return {
      label: "Self pickup pending",
      className: "border-amber-200 bg-amber-50 text-amber-700",
      icon: PackageCheck,
    };
  if (
    order.invoiceFulfillmentMode === "delivery" &&
    order.invoiceDeliveryStatus === "not_assigned"
  )
    return {
      label: "Waiting for delivery management",
      className: "border-indigo-200 bg-indigo-50 text-indigo-700",
      icon: Truck,
    };
  if (
    order.invoiceFulfillmentMode === "internal_delivery" &&
    order.invoiceDeliveryStatus === "not_assigned"
  )
    return {
      label: "Awaiting rider",
      className: "border-sky-200 bg-sky-50 text-sky-700",
      icon: Truck,
    };
  if (order.deliveryGroupStatus === "partial")
    return {
      label: "Partial delivery",
      className: "border-amber-200 bg-amber-50 text-amber-700",
      icon: AlertCircle,
    };
  if (order.deliveryGroupStatus === "out_for_delivery")
    return {
      label: "Out for delivery",
      className: "border-blue-200 bg-blue-50 text-blue-700",
      icon: Truck,
    };
  if (order.deliveryGroupStatus === "assigned" || order.deliverymanId)
    return {
      label: "Delivery assigned",
      className: "border-sky-200 bg-sky-50 text-sky-700",
      icon: Truck,
    };
  if (order.invoicePrepared || order.readyAt || order.packingStartedAt)
    return {
      label: "Ready for Invoice",
      className: "border-violet-200 bg-violet-50 text-violet-700",
      icon: PackageCheck,
    };
  if (order.status === "processing")
    return {
      label: "Processing",
      className: "border-blue-200 bg-blue-50 text-blue-700",
      icon: Truck,
    };
  if (order.status === "confirmed")
    return {
      label: "Approved",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      icon: CheckCircle2,
    };
  return {
    label: "Pending Approval",
    className: "border-amber-200 bg-amber-50 text-amber-700",
    icon: Clock,
  };
}

/* ── Cells (client 2026-12-12) ───────────────────────────── */

export const ORDER_TYPE_LABELS: Record<string, string> = {
  direct: "Direct",
  salesman: "Salesman",
  estimate: "Estimate",
  pre_order: "Pre-Order",
};

/** The order's status; `iconOnly` keeps the label for screen readers. */
export function OrderStatusBadge({
  order,
  iconOnly,
}: {
  order: OrderRow;
  iconOnly?: boolean;
}) {
  const badge = statusBadge(order);
  const Icon = badge.icon;
  return (
    <span
      title={badge.label}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium",
        iconOnly
          ? "size-7 justify-center"
          : "whitespace-normal px-2 py-0.5 text-xs leading-tight max-xl:max-w-32",
        badge.className,
      )}
    >
      <Icon className={cn("shrink-0", iconOnly ? "size-3.5" : "size-3")} />
      {iconOnly ? <span className="sr-only">{badge.label}</span> : badge.label}
    </span>
  );
}
