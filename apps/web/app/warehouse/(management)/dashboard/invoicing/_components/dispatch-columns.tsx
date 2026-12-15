"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ArrowRight, FileText } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  canShowDispatchAction,
  customerName,
  getDispatchActionLabel,
} from "./dispatch-utils";

export type DispatchStatus =
  | "ready_for_dispatch"
  | "partially_invoiced"
  | "invoiced";

export type DispatchOrderRow = {
  id: number;
  orderNumber: string;
  status: DispatchStatus;
  createdAt: string | Date;
  readyAt: string | Date | null;
  customer: {
    id: string;
    name: string;
    phoneNumber: string | null;
    shopName: string | null;
    warehouseName: string | null;
  };
  shipping: {
    name: string;
    phone: string;
    address: string;
    city: string;
    area: string | null;
  };
  progress: {
    approvedQty: number;
    invoicedQty: number;
    remainingQty: number;
    approvedTotal: string;
    invoicedTotal: string;
    remainingTotal: string;
  };
  items: Array<{
    orderItemId: number;
    productId: number;
    productName: string;
    productSku: string;
    approvedQty: number;
    invoicedQty: number;
    remainingQty: number;
    unitPrice: string;
    lineTotal: string;
  }>;
  invoices: Array<{
    id: number;
    invoiceNumber: string;
    invoiceType: "main" | "split";
    splitSequence: number | null;
    grandTotal: string;
    deliveryStatus: string;
    fulfillmentMode: string | null;
    completionOtpVerifiedAt: string | Date | null;
    needsFulfillmentConfig: boolean;
    createdAt: string;
  }>;
};

/** Ready / Partial / Invoiced, the Invoicing tabs' names. */
export const INVOICING_STATUS: Record<
  DispatchStatus,
  { label: string; tone: string }
> = {
  ready_for_dispatch: {
    label: "Ready",
    tone: "border-violet-200 bg-violet-50 text-violet-700",
  },
  partially_invoiced: {
    label: "Partial",
    tone: "border-amber-200 bg-amber-50 text-amber-800",
  },
  invoiced: {
    label: "Invoiced",
    tone: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
};

const money = (value: string | number) =>
  `৳${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * Invoicing list columns (client 2026-12-14): ID No (the order), Customer,
 * Location, Item, Amount, Status, and the row actions. Phones drop Amount
 * and the actions; the row itself opens the order's invoicing.
 */
export function getDispatchColumns(
  isMobile: boolean,
): ColumnDef<DispatchOrderRow>[] {
  const columns: ColumnDef<DispatchOrderRow>[] = [
    {
      accessorKey: "orderNumber",
      header: "ID No",
      cell: ({ row }) => (
        <span
          className={cn(
            "font-medium tabular-nums",
            isMobile && "block truncate",
          )}
        >
          {row.original.orderNumber}
        </span>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => (
        <div className="min-w-0">
          <span className="block truncate font-medium">
            {customerName(row.original)}
          </span>
          <span className="block truncate text-xs text-muted-foreground tabular-nums">
            {row.original.customer.phoneNumber || row.original.shipping.phone}
          </span>
        </div>
      ),
    },
    {
      id: "location",
      header: "Location",
      cell: ({ row }) => {
        const { area, city } = row.original.shipping;
        const cityLabel = city && city !== "N/A" ? city : null;
        return (
          <div className="min-w-0">
            <span className="block truncate">{area || cityLabel || "—"}</span>
            {area && cityLabel ? (
              <span className="block truncate text-xs text-muted-foreground">
                {cityLabel}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      // Still to invoice out of the accepted quantity: what matters here.
      id: "item",
      header: () => <div className="text-right">Item</div>,
      cell: ({ row }) => {
        const { remainingQty, approvedQty } = row.original.progress;
        return (
          <div
            className="text-right tabular-nums"
            title={`${remainingQty} of ${approvedQty} accepted still to invoice`}
          >
            <span className="font-medium">{remainingQty}</span>
            <span className="text-muted-foreground"> / {approvedQty}</span>
          </div>
        );
      },
    },
  ];

  if (!isMobile) {
    columns.push({
      id: "amount",
      header: () => <div className="text-right">Amount</div>,
      cell: ({ row }) => (
        <div className="text-right font-medium tabular-nums">
          {money(row.original.progress.approvedTotal)}
        </div>
      ),
    });
  }

  columns.push({
    id: "status",
    header: () => (
      <div className={isMobile ? "text-right" : undefined}>Status</div>
    ),
    cell: ({ row }) => {
      const shown = INVOICING_STATUS[row.original.status];
      return (
        <div className={isMobile ? "text-right" : undefined}>
          <span
            className={cn(
              "inline-flex items-center rounded-md border font-medium",
              isMobile ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs",
              shown.tone,
            )}
          >
            {shown.label}
          </span>
        </div>
      );
    },
  });

  if (!isMobile) {
    columns.push({
      id: "actions",
      header: () => <div className="text-right">Action</div>,
      cell: ({ row }) => {
        const order = row.original;
        const showDispatch = canShowDispatchAction(order);
        return (
          // The row opens the invoicing; these buttons stop that click.
          <div
            className="flex flex-wrap items-center justify-end gap-1.5"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            role="presentation"
          >
            {showDispatch ? (
              <Link
                href={`/warehouse/dashboard/invoicing/${order.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-violet-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-violet-700"
              >
                <FileText className="size-3" />
                {getDispatchActionLabel(order)}
              </Link>
            ) : null}
            <Link
              href={`/warehouse/dashboard/order-management/${order.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
            >
              View
              <ArrowRight className="size-3" />
            </Link>
          </div>
        );
      },
    });
  }

  return columns;
}
