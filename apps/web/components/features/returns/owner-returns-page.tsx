"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye, FileText, Plus, RotateCcw, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  Amount,
  Field,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/**
 * Returns per invoice (client 2026-12-18), at most five columns (client):
 * Invoice (Return ID under it) · Customer/Supplier · Amount · Status ·
 * Action; phones leave out Status. "sales": what customers returned to
 * this wholesaler, under Sales Management. "purchase": what it returned to its
 * suppliers, under Purchase Management, view only. A row opens a full-screen
 * detail laid out like the Purchase Order detail.
 */
type Portal = "warehouse" | "shopOwner";

/** Both portals serve the same shapes; the retailer's are scoped to its shop. */
function returnsApi(portal: Portal) {
  return portal === "warehouse" ? orpc.warehouse : orpc.shopOwner;
}

export function OwnerReturnsPage({
  side,
  portal = "warehouse",
}: {
  side: "sales" | "purchase";
  portal?: Portal;
}) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const partyLabel = side === "sales" ? "Customer" : "Supplier";
  const buyerReturns = side === "purchase" && portal === "shopOwner";
  const sellerBuyerReturns = side === "sales" && portal === "warehouse";

  const pendingBuyer = useQuery({
    ...orpc.warehouse.listPendingBuyerReturns.queryOptions({
      input: undefined,
    }),
    enabled: sellerBuyerReturns,
  });

  const list = useQuery(
    returnsApi(portal).getOwnerReturns.queryOptions({
      input: { side, search: search.trim() || undefined },
    }),
  );
  const rows = list.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Returns</h1>
          <p className="text-sm text-muted-foreground">
            {side === "sales"
              ? "Invoices returned by your customers, one row per invoice."
              : buyerReturns
                ? "Your return requests to suppliers."
                : "Invoices your suppliers took back, one row per invoice."}
          </p>
        </div>
        {buyerReturns ? (
          <Button asChild className="gap-1.5">
            <Link href="/dashboard/purchase-returns/create">
              <Plus className="size-4" />
              Create Return
            </Link>
          </Button>
        ) : null}
      </div>

      {sellerBuyerReturns && (pendingBuyer.data?.length ?? 0) > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3">
          <p className="text-sm font-medium text-amber-900">
            Pending retailer return requests
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {pendingBuyer.data?.map((row) => (
              <li key={row.returnId}>
                <Link
                  href={`/dashboard/sales-returns/${row.returnId}`}
                  className="font-medium text-amber-950 underline-offset-2 hover:underline"
                >
                  {row.returnNumber}
                </Link>
                {" · "}
                {row.buyerName} · {money(row.amount)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Search return, invoice, order or ${partyLabel.toLowerCase()}`}
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table
          className={
            isMobile
              ? "table-fixed text-xs [&_td]:px-1.5 [&_th]:px-1.5"
              : undefined
          }
        >
          {isMobile ? (
            <colgroup>
              <col className="w-[42%]" />
              <col className="w-[26%]" />
              <col className="w-[22%]" />
              <col className="w-[10%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Invoice</TableHead>
              <TableHead>{partyLabel}</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              {isMobile ? null : <TableHead>Status</TableHead>}
              <TableHead className="text-right">
                {isMobile ? <span className="sr-only">View</span> : "Action"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={isMobile ? 4 : 5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={isMobile ? 4 : 5}
                  className="py-12 text-center"
                >
                  <RotateCcw className="mx-auto mb-2 size-8 text-muted-foreground/60" />
                  <p className="font-medium">No returns yet</p>
                  <p className="text-sm text-muted-foreground">
                    {side === "sales"
                      ? portal === "warehouse"
                        ? "Cancel an undelivered invoice with Order Cancel on its Invoicing page, and it shows here."
                        : "Cancel an undelivered invoice with Order Cancel on Dispatch Orders, and it shows here."
                      : "When a supplier cancels one of your invoices, it shows here."}
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => {
                    if (
                      sellerBuyerReturns &&
                      row.requestedByBuyer &&
                      ["pending", "approved", "collected"].includes(row.status)
                    ) {
                      router.push(`/dashboard/sales-returns/${row.id}`);
                      return;
                    }
                    if (buyerReturns && row.status === "draft") {
                      router.push(`/dashboard/purchase-returns/${row.id}/edit`);
                      return;
                    }
                    if (
                      buyerReturns &&
                      ["pending", "approved", "collected", "rejected"].includes(
                        row.status,
                      )
                    ) {
                      router.push(`/dashboard/purchase-returns/${row.id}`);
                      return;
                    }
                    setOpenId(row.id);
                  }}
                >
                  <TableCell className="whitespace-nowrap font-medium tabular-nums">
                    {row.invoiceNumber}
                    <span className="block text-xs font-normal text-muted-foreground">
                      {row.returnNumber}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {row.party}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {money(row.amount)}
                  </TableCell>
                  {isMobile ? null : (
                    <TableCell>
                      <StatusPill
                        status={row.status}
                        requestedByBuyer={row.requestedByBuyer}
                      />
                    </TableCell>
                  )}
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size={isMobile ? "icon" : "sm"}
                      className={isMobile ? "size-7" : "gap-1.5"}
                      aria-label={`View ${row.returnNumber}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenId(row.id);
                      }}
                    >
                      <Eye className="size-4" />
                      {isMobile ? null : "View"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={openId != null}
        onOpenChange={(open) => {
          if (!open) setOpenId(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className={
            isMobile
              ? // Phone: full screen.
                "top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 ring-0 sm:max-w-none"
              : // Desktop: a compact modal, since it is only a view.
                "flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
          }
        >
          {openId != null ? (
            <ReturnDetail
              portal={portal}
              returnId={openId}
              isMobile={isMobile}
              onClose={() => setOpenId(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ReturnDetail({
  portal,
  returnId,
  isMobile,
  onClose,
}: {
  portal: Portal;
  returnId: number;
  isMobile: boolean;
  onClose: () => void;
}) {
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const query = useQuery(
    returnsApi(portal).getOwnerReturnDetail.queryOptions({
      input: { returnId },
    }),
  );
  const detail = query.data;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
        <DialogTitle className="min-w-0 flex-1 truncate text-base font-semibold">
          {detail?.returnNumber ?? "Return"}
        </DialogTitle>
        {detail ? (
          <StatusPill
            status={detail.status}
            requestedByBuyer={detail.requestedByBuyer}
          />
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close"
          className="shrink-0"
        >
          <X className="size-5" />
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-muted/20">
        <div className="flex w-full flex-col gap-3 p-4">
          {query.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !detail ? (
            <p className="text-sm text-muted-foreground">
              {query.error?.message ?? "Return not found."}
            </p>
          ) : (
            <>
              <Panel title="Return Information">
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 sm:[&>div]:grid-cols-[6.5rem_minmax(0,1fr)]">
                  <Field label="Return ID" mono>
                    {detail.returnNumber}
                  </Field>
                  <Field label="Invoice" mono>
                    {detail.invoice?.invoiceNumber ?? "—"}
                  </Field>
                  <Field label="Order Ref" mono>
                    {detail.orderNumber}
                  </Field>
                  <Field
                    label={detail.side === "sales" ? "Customer" : "Supplier"}
                  >
                    {
                      (detail.side === "sales"
                        ? detail.customer
                        : detail.supplier
                      ).name
                    }
                    {(detail.side === "sales"
                      ? detail.customer
                      : detail.supplier
                    ).phone ? (
                      <span className="text-muted-foreground">
                        {" "}
                        (
                        {
                          (detail.side === "sales"
                            ? detail.customer
                            : detail.supplier
                          ).phone
                        }
                        )
                      </span>
                    ) : null}
                  </Field>
                  <Field label="Return Date">
                    {formatDateTime(detail.createdAt)}
                  </Field>
                  <Field label="Invoice Date">
                    {detail.invoice
                      ? formatDateTime(detail.invoice.createdAt)
                      : "—"}
                  </Field>
                  <Field label="Return Type">
                    {detail.returnType === "full" ? "Full invoice" : "Partial"}
                  </Field>
                  <Field label="Returned By">{detail.processedBy ?? "—"}</Field>
                  <Field label="Reason">{detail.reason}</Field>
                  <Field label="Status">
                    {statusLabel(detail.status, detail.requestedByBuyer)}
                  </Field>
                </dl>
              </Panel>

              <Panel title="Product Details" flush>
                <Table className={isMobile ? "table-fixed text-xs" : undefined}>
                  {isMobile ? (
                    <colgroup>
                      <col className="w-[52%]" />
                      <col className="w-[20%]" />
                      <col className="w-[28%]" />
                    </colgroup>
                  ) : null}
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Product</TableHead>
                      <TableHead>Variant</TableHead>
                      {isMobile ? null : (
                        <TableHead className="text-right">Qty</TableHead>
                      )}
                      <TableHead className="text-right">
                        {isMobile ? "Returned" : "Rate"}
                      </TableHead>
                      {isMobile ? null : (
                        <TableHead className="text-right">Value</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.lines.map((line, index) => (
                      <TableRow key={`${line.product}-${index}`}>
                        <TableCell className="whitespace-normal align-top font-medium">
                          {line.product}
                          {isMobile && line.saleType
                            ? ` - ${line.saleType}`
                            : ""}
                          {isMobile && line.productCode ? (
                            <span className="block font-normal tabular-nums text-muted-foreground">
                              {line.productCode}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-normal align-top text-muted-foreground">
                          {line.variant}
                        </TableCell>
                        {isMobile ? (
                          // Phone, per the client's mobile document: the
                          // returned quantity, with the ordered one under it.
                          <TableCell className="text-right align-top tabular-nums">
                            <span className="inline-flex h-7 min-w-10 items-center justify-center rounded-md border px-2 text-sm font-medium">
                              {line.quantity}
                            </span>
                            {line.ordered != null ? (
                              <span className="mt-1 block whitespace-nowrap text-muted-foreground">
                                Ordered - {line.ordered}
                              </span>
                            ) : null}
                          </TableCell>
                        ) : (
                          <>
                            <TableCell className="text-right align-top tabular-nums">
                              {line.quantity}
                            </TableCell>
                            <TableCell className="text-right align-top tabular-nums">
                              {money(line.rate)}
                            </TableCell>
                            <TableCell className="text-right align-top font-medium tabular-nums">
                              {money(line.value)}
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <dl className="space-y-1 border-t px-4 py-3 text-sm md:ml-auto md:w-80">
                  <Amount label="Subtotal" value={detail.amounts.subtotal} />
                  <Amount label="Discount" value={-detail.amounts.discount} />
                  <Amount label="VAT" value={detail.amounts.vat} />
                  <Amount
                    label="Delivery Charge"
                    value={detail.amounts.delivery}
                  />
                  <Amount label="Other Charge" value={detail.amounts.other} />
                  <Amount
                    label="Return Amount"
                    value={detail.amounts.total}
                    total
                  />
                </dl>
              </Panel>

              {detail.refundNote ? (
                <Panel title="Refund">
                  <p className="text-sm">{detail.refundNote}</p>
                </Panel>
              ) : null}
            </>
          )}
        </div>
      </div>

      {detail?.invoice ? (
        <footer className="flex shrink-0 justify-end gap-2 border-t bg-card px-4 py-3">
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setViewInvoiceId(detail.invoice?.id ?? null)}
          >
            <FileText className="size-4" />
            View Invoice
          </Button>
        </footer>
      ) : null}

      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}

function StatusPill({
  status,
  requestedByBuyer,
}: {
  status: string;
  requestedByBuyer: boolean;
}) {
  const cancelOrder = isCancelOrder(status, requestedByBuyer);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        cancelOrder
          ? "bg-red-100 text-red-800"
          : status === "processed" ||
              status === "approved" ||
              status === "collected"
            ? "bg-emerald-100 text-emerald-800"
            : status === "rejected"
              ? "bg-red-100 text-red-800"
              : status === "draft"
                ? "bg-zinc-100 text-zinc-800"
                : "bg-amber-100 text-amber-800",
      )}
    >
      {statusLabel(status, requestedByBuyer)}
    </span>
  );
}

/**
 * A whole invoice cancelled by the buyer or the seller (not a return the
 * buyer requested) reads "Cancel Order" (client rules 2026-12-20).
 */
function isCancelOrder(status: string, requestedByBuyer: boolean) {
  return status === "processed" && !requestedByBuyer;
}

function statusLabel(status: string, requestedByBuyer: boolean) {
  if (isCancelOrder(status, requestedByBuyer)) return "Cancel Order";
  switch (status) {
    case "processed":
      return "Returned";
    case "approved":
      return "Accepted";
    case "pending":
      return "Pending";
    case "collected":
      return "Collected";
    case "draft":
      return "Draft";
    case "rejected":
      return "Rejected";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

function money(value: number) {
  return `৳${(Number.isFinite(value) ? value : 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(value: string | Date) {
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
