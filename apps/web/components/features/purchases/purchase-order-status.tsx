import {
  Ban,
  CheckCircle2,
  FileText,
  Package,
  PackageCheck,
  Send,
  Truck,
  UserCheck,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { PurchaseOrderStatus } from "./purchase-order-types";

/** An invoice the seller cancelled as a full return (client 2026-12-18). */
type BadgeStatus =
  | PurchaseOrderStatus
  | "returned"
  | "cancel_invoice"
  // Where a retailer's invoice is, on its Delivery page (client 2026-12-23).
  | "ready"
  | "assigned"
  | "failed";

const STATUS: Record<
  BadgeStatus,
  { label: string; icon: ReactNode; className: string }
> = {
  submitted: {
    label: "Submitted",
    icon: <Send aria-hidden="true" className="size-3.5" />,
    className: "text-zinc-700 border-zinc-200 bg-zinc-50",
  },
  accepted: {
    label: "Accepted",
    icon: <CheckCircle2 aria-hidden="true" className="size-3.5" />,
    className: "text-blue-700 border-blue-200 bg-blue-50",
  },
  invoiced: {
    label: "Invoiced",
    icon: <FileText aria-hidden="true" className="size-3.5" />,
    className: "text-violet-700 border-violet-200 bg-violet-50",
  },
  ready: {
    label: "Ready",
    icon: <Package aria-hidden="true" className="size-3.5" />,
    className: "text-violet-700 border-violet-200 bg-violet-50",
  },
  assigned: {
    label: "Assigned",
    icon: <UserCheck aria-hidden="true" className="size-3.5" />,
    className: "text-blue-700 border-blue-200 bg-blue-50",
  },
  failed: {
    label: "Delivery Failed",
    icon: <XCircle aria-hidden="true" className="size-3.5" />,
    className: "text-red-700 border-red-200 bg-red-50",
  },
  delivering: {
    label: "Delivering",
    icon: <Truck aria-hidden="true" className="size-3.5" />,
    className: "text-amber-700 border-amber-200 bg-amber-50",
  },
  delivered: {
    label: "Delivered",
    icon: <PackageCheck aria-hidden="true" className="size-3.5" />,
    className: "text-emerald-700 border-emerald-200 bg-emerald-50",
  },
  cancelled: {
    label: "Cancelled",
    icon: <XCircle aria-hidden="true" className="size-3.5" />,
    className: "text-zinc-600 border-zinc-200 bg-zinc-50",
  },
  cancel_order: {
    label: "Cancel Order",
    icon: <Ban aria-hidden="true" className="size-3.5" />,
    className: "text-red-700 border-red-200 bg-red-50",
  },
  rejected: {
    label: "Rejected",
    icon: <XCircle aria-hidden="true" className="size-3.5" />,
    className: "text-red-700 border-red-200 bg-red-50",
  },
  cancel_invoice: {
    label: "Cancel Invoice",
    icon: <Ban aria-hidden="true" className="size-3.5" />,
    className: "text-red-700 border-red-200 bg-red-50",
  },
  // An invoice cancelled as a whole (by the buyer or the seller) reads
  // "Cancel Order" on both sides (client rules 2026-12-20).
  returned: {
    label: "Cancel Order",
    icon: <Ban aria-hidden="true" className="size-3.5" />,
    className: "text-red-700 border-red-200 bg-red-50",
  },
};

/**
 * One of the five purchase order statuses. `iconOnly` keeps the label for
 * screen readers and a tooltip, for the narrow mobile list. A partly
 * invoiced order reads "Invoiced (Partial)", which takes the place of
 * "(Edited)" (client 2026-12-14).
 */
export function PurchaseOrderStatusBadge({
  status,
  edited,
  partial,
  iconOnly,
}: {
  status: BadgeStatus;
  edited?: boolean;
  partial?: boolean;
  iconOnly?: boolean;
}) {
  const config = STATUS[status];
  const label =
    partial && status === "invoiced"
      ? `${config.label} (Partial)`
      : edited
        ? `${config.label} (Edited)`
        : config.label;
  return (
    <span
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-md border font-medium",
        iconOnly ? "size-7 justify-center" : "px-2 py-0.5 text-xs",
        config.className,
      )}
    >
      {config.icon}
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </span>
  );
}
