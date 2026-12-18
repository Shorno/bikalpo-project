"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { cn } from "@/lib/utils";
import { customerName } from "./dispatch-utils";

export type DispatchStatus =
  | "ready_for_dispatch"
  | "partially_invoiced"
  | "invoiced";

export type DispatchOrderRow = {
  id: number;
  orderNumber: string;
  status: DispatchStatus;
  /** Every invoice delivered, or cancelled/returned after invoicing. */
  finished?: boolean;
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

/** The Invoice column: Full, Partial, or nothing before the first invoice. */
const INVOICE_LABEL: Record<DispatchStatus, { label: string; tone: string }> = {
  ready_for_dispatch: { label: "", tone: "" },
  partially_invoiced: { label: "Partial", tone: "text-amber-700" },
  invoiced: { label: "Full", tone: "text-emerald-700" },
};

/**
 * Invoicing list (client layout, 2026-12-15): Order ID · Customer · Items ·
 * Amount · Invoice. At most five columns (client): the Location reads under
 * the customer on desktop and is left out on phones. The row opens the
 * order's invoicing page.
 */
export function getDispatchColumns(
  isMobile: boolean,
): ColumnDef<DispatchOrderRow>[] {
  const cell = cn("block truncate", isMobile && "text-xs");
  const columns: ColumnDef<DispatchOrderRow>[] = [
    {
      accessorKey: "orderNumber",
      header: "Order ID",
      cell: ({ row }) => (
        <span
          className={cn(cell, "font-medium tabular-nums")}
          title={row.original.orderNumber}
        >
          {row.original.orderNumber}
        </span>
      ),
    },
    {
      id: "customer",
      header: "Customer",
      cell: ({ row }) => {
        const { area, city } = row.original.shipping;
        const location = area || (city && city !== "N/A" ? city : "");
        return (
          <span className={cell} title={customerName(row.original)}>
            {customerName(row.original)}
            {!isMobile && location ? (
              <span className="block truncate text-xs text-muted-foreground">
                {location}
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      // Units still to invoice of those accepted, so a fully invoiced order
      // reads 0 (client 2026-12-14, 2026-12-18).
      id: "items",
      header: () => <div className="text-right">Items</div>,
      cell: ({ row }) => {
        const { remainingQty, approvedQty } = row.original.progress;
        return (
          <span
            className={cn(cell, "text-right tabular-nums")}
            title={`${remainingQty} of ${approvedQty} accepted still to invoice`}
          >
            <span className={cn(remainingQty > 0 && "font-semibold")}>
              {remainingQty}
            </span>
            <span className="text-muted-foreground"> / {approvedQty}</span>
          </span>
        );
      },
    },
    {
      id: "amount",
      header: () => <div className="text-right">Amount</div>,
      cell: ({ row }) => (
        <span className={cn(cell, "text-right tabular-nums")}>
          {isMobile
            ? Number(row.original.progress.approvedTotal || 0).toLocaleString(
                "en-IN",
                { maximumFractionDigits: 0 },
              )
            : money(row.original.progress.approvedTotal)}
        </span>
      ),
    },
    {
      id: "invoice",
      header: "Invoice",
      cell: ({ row }) => {
        const shown = INVOICE_LABEL[row.original.status];
        return (
          <span className={cn(cell, "font-medium", shown.tone)}>
            {shown.label}
          </span>
        );
      },
    },
  ];
  return columns;
}
