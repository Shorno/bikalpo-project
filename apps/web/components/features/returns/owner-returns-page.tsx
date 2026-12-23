"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  type LucideIcon,
  PackageCheck,
  Paperclip,
  Plus,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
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
 * Returns, laid out like the Purchase Order list (client 2026-12-20): search
 * and Date Range / Status / Name filters, then five columns: Return ID (its
 * invoice or order under it) · Name · Item · Amount · Status with View beside
 * it. "sales": what customers returned to this seller. "purchase": its own
 * returns to suppliers. The View follows the client's return document.
 */
type Portal = "warehouse" | "shopOwner";

/** Both portals serve the same shapes; the retailer's are scoped to its shop. */
function returnsApi(portal: Portal) {
  return portal === "warehouse" ? orpc.warehouse : orpc.shopOwner;
}

const ALL = "all";

const DATE_RANGES = [
  { id: "today", name: "Today" },
  { id: "7d", name: "Last 7 days" },
  { id: "month", name: "This month" },
  { id: "year", name: "This year" },
];

function rangeStart(range: string) {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (range) {
    case "today":
      return day;
    case "7d":
      return new Date(day.getFullYear(), day.getMonth(), day.getDate() - 6);
    case "month":
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case "year":
      return new Date(now.getFullYear(), 0, 1);
    default:
      return null;
  }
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
  const [range, setRange] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [name, setName] = useState(ALL);
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<number | null>(null);
  const buyerReturns = side === "purchase" && portal === "shopOwner";
  const sellerBuyerReturns = side === "sales" && portal === "warehouse";

  // Client rules: a retailer's request joins the Return list only once it is
  // accepted and collected; until then it waits under Requests.
  const [view, setView] = useState<"returns" | "requests">("returns");

  const list = useQuery(
    returnsApi(portal).getOwnerReturns.queryOptions({
      input: { side, search: search.trim() || undefined },
    }),
  );
  const isRequest = (row: { status: string; requestedByBuyer: boolean }) =>
    row.requestedByBuyer &&
    ["pending", "approved", "rejected", "cancelled"].includes(row.status);
  const requestRows = sellerBuyerReturns
    ? (list.data ?? []).filter(isRequest)
    : [];
  const openRequests = requestRows.filter((row) =>
    ["pending", "approved"].includes(row.status),
  ).length;
  const allRows = sellerBuyerReturns
    ? view === "requests"
      ? requestRows
      : (list.data ?? []).filter((row) => !isRequest(row))
    : (list.data ?? []);
  const labelOf = (row: { status: string; requestedByBuyer: boolean }) =>
    statusLabel(row.status, row.requestedByBuyer);
  const statusOptions = [...new Set(allRows.map(labelOf))]
    .sort()
    .map((label) => ({ id: label, name: label }));
  const nameOptions = [...new Set(allRows.map((row) => row.party))]
    .sort()
    .map((party) => ({ id: party, name: party }));
  const from = rangeStart(range);
  const rows = allRows.filter(
    (row) =>
      (!from || new Date(row.createdAt) >= from) &&
      (status === ALL || labelOf(row) === status) &&
      (name === ALL || row.party === name),
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = rows.slice(
    (currentPage - 1) * LIST_PAGE_SIZE,
    currentPage * LIST_PAGE_SIZE,
  );
  /** Every filter starts again from the first page. */
  const fromFirstPage =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };
  const hasFilters =
    Boolean(search) || range !== ALL || status !== ALL || name !== ALL;

  // A buyer's request opens its own page: the form while it's a draft, the
  // approval page for the seller. Other returns open the View box.
  const openRow = (row: {
    id: number;
    status: string;
    requestedByBuyer: boolean;
  }) => {
    // A full page only while there is something to do; a finished return
    // opens the View box, the same on both sides. Seller: Accept / Reject,
    // Collect, then settle ("collected" means not settled yet).
    if (
      sellerBuyerReturns &&
      row.requestedByBuyer &&
      ["pending", "approved", "collected"].includes(row.status)
    ) {
      router.push(`/dashboard/sales-returns/${row.id}`);
      return;
    }
    // Buyer: keep editing a draft, or cancel a request still pending.
    if (buyerReturns && row.status === "draft") {
      router.push(`/dashboard/purchase-returns/${row.id}/edit`);
      return;
    }
    if (buyerReturns && row.status === "pending") {
      router.push(`/dashboard/purchase-returns/${row.id}`);
      return;
    }
    setOpenId(row.id);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Title only, like the Purchase Order list. */}
        <h1 className="text-xl font-bold tracking-tight">Returns</h1>
        {buyerReturns ? (
          <Button asChild className="gap-1.5">
            <Link href="/dashboard/purchase-returns/create">
              <Plus className="size-4" />
              Create Return
            </Link>
          </Button>
        ) : null}
      </div>

      {sellerBuyerReturns ? (
        <div className="flex gap-2" role="tablist" aria-label="Returns view">
          <Button
            role="tab"
            aria-selected={view === "returns"}
            variant={view === "returns" ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setView("returns");
              setStatus(ALL);
              setPage(1);
            }}
          >
            Returns
          </Button>
          <Button
            role="tab"
            aria-selected={view === "requests"}
            variant={view === "requests" ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setView("requests");
              setStatus(ALL);
              setPage(1);
            }}
          >
            Requests{openRequests > 0 ? ` (${openRequests})` : ""}
          </Button>
        </div>
      ) : null}

      <CatalogFilterPanel
        search={search}
        onSearchChange={fromFirstPage(setSearch)}
        searchPlaceholder={
          side === "purchase"
            ? "Wholesaler / Product / PO ID"
            : "Customer / Product / Order ID"
        }
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setRange(ALL);
          setStatus(ALL);
          setName(ALL);
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={statusOptions}
          onValueChange={fromFirstPage(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Name"
          value={name}
          options={nameOptions}
          onValueChange={fromFirstPage(setName)}
        />
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={range}
          options={DATE_RANGES}
          onValueChange={fromFirstPage(setRange)}
        />
      </CatalogFilterPanel>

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
              <col className="w-[29%]" />
              <col className="w-[25%]" />
              <col className="w-[16%]" />
              <col className="w-[18%]" />
              <col className="w-[12%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Return ID</TableHead>
              <TableHead>
                {side === "purchase" ? "Supplier" : "Customer"}
              </TableHead>
              <TableHead className="text-right">Items</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className={isMobile ? "text-center" : "text-right"}>
                {isMobile ? <span className="sr-only">Status</span> : "Status"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 4 }).map((_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={5}
                  className="whitespace-normal py-12 text-center"
                >
                  <RotateCcw className="mx-auto mb-2 size-8 text-muted-foreground/60" />
                  <p className="font-medium">
                    {hasFilters
                      ? "No returns match these filters"
                      : view === "requests" && sellerBuyerReturns
                        ? "No return requests"
                        : "No returns yet"}
                  </p>
                  {hasFilters ? null : (
                    <p className="text-sm text-muted-foreground">
                      {view === "requests" && sellerBuyerReturns
                        ? "Returns your retailers ask for wait here until you accept and collect them."
                        : side === "sales"
                          ? "Returns from your customers and cancelled invoices show here."
                          : buyerReturns
                            ? "Use Create Return to send goods back to a supplier."
                            : "Returns to your suppliers show here."}
                    </p>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => openRow(row)}
                >
                  <TableCell className="tabular-nums">
                    <span
                      className={cn(
                        "block font-medium",
                        isMobile && "truncate",
                      )}
                      title={row.returnNumber}
                    >
                      {isMobile
                        ? row.returnNumber.replace(/^RET-/, "")
                        : row.returnNumber}
                    </span>
                  </TableCell>
                  <TableCell
                    className={cn(
                      "font-medium",
                      isMobile && "whitespace-normal break-words leading-tight",
                    )}
                  >
                    {row.party}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      isMobile && "whitespace-normal leading-tight",
                    )}
                  >
                    {itemsText(row)}
                  </TableCell>
                  {/* A plain number, as on the client's return list. */}
                  <TableCell className="text-right tabular-nums">
                    {row.amount.toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}
                  </TableCell>
                  {isMobile ? (
                    // Phone: the status as an icon, like the order lists
                    // (2026-12-23); tapping the row opens the View.
                    <TableCell className="text-center">
                      <StatusIcon
                        status={row.status}
                        requestedByBuyer={row.requestedByBuyer}
                      />
                    </TableCell>
                  ) : (
                    <TableCell className="text-right">
                      {/* Status and View side by side (client 2026-12-20). */}
                      <span className="inline-flex items-center justify-end gap-1">
                        <StatusText
                          status={row.status}
                          requestedByBuyer={row.requestedByBuyer}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 shrink-0"
                          aria-label={`View ${row.returnNumber}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openRow(row);
                          }}
                        >
                          <Eye className="size-4" />
                        </Button>
                      </span>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListFooter
          page={currentPage}
          total={rows.length}
          noun="return"
          onPageChange={setPage}
        />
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

  const party = detail
    ? detail.side === "sales"
      ? detail.customer
      : detail.supplier
    : null;
  const charges = detail
    ? (
        [
          ["Discount", -detail.amounts.discount],
          ["VAT", detail.amounts.vat],
          ["Delivery Charge", detail.amounts.delivery],
          ["Other Charge", detail.amounts.other],
        ] as const
      ).filter(([, value]) => value !== 0)
    : [];

  // Laid out like the client's return document: Name, Date, Return Ref and
  // Reason at the top with the Amount on the right, then the items with their
  // Product ID, the note and attachment, and the totals.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-base font-semibold tabular-nums">
            {detail?.returnNumber ?? "Return"}
          </DialogTitle>
          {detail ? (
            <StatusText
              status={detail.status}
              requestedByBuyer={detail.requestedByBuyer}
              className="text-xs"
            />
          ) : null}
        </div>
        {detail ? (
          <div className="shrink-0 text-right">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Amount
            </p>
            <p className="font-semibold tabular-nums">
              {money(detail.amounts.total)}
            </p>
          </div>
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

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex w-full flex-col gap-4 p-4">
          {query.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : !detail || !party ? (
            <p className="text-sm text-muted-foreground">
              {query.error?.message ?? "Return not found."}
            </p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <Info label="Name">
                  {party.name}
                  {party.phone ? (
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {party.phone}
                    </span>
                  ) : null}
                </Info>
                <Info label="Date">
                  {detail.returnDate
                    ? new Date(
                        `${detail.returnDate}T00:00:00`,
                      ).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : formatDateTime(detail.createdAt)}
                </Info>
                <Info label="Return Ref" mono>
                  {detail.returnRef ?? detail.reference}
                </Info>
                <Info label="Reason">{detail.reason}</Info>
                {detail.returnRef ? (
                  <Info label="Return from" mono>
                    {detail.reference}
                  </Info>
                ) : null}
              </dl>

              <div className="overflow-hidden rounded-lg border">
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
                      {isMobile ? null : <TableHead>Product ID</TableHead>}
                      <TableHead>Product</TableHead>
                      <TableHead>Variant</TableHead>
                      {isMobile ? null : (
                        <TableHead className="text-right">Order</TableHead>
                      )}
                      <TableHead className="text-right">
                        {isMobile ? "Returned" : "Return"}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.lines.map((line, index) => (
                      <TableRow key={`${line.product}-${index}`}>
                        {isMobile ? null : (
                          <TableCell className="align-top tabular-nums text-muted-foreground">
                            {line.productCode ?? "—"}
                          </TableCell>
                        )}
                        <TableCell className="whitespace-normal align-top font-medium">
                          {line.product}
                          {line.saleType ? (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              - {line.saleType}
                            </span>
                          ) : null}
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
                          // Phone, per the client's document: the returned
                          // quantity, with the ordered one under it.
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
                              {line.ordered ?? "—"}
                            </TableCell>
                            <TableCell className="text-right align-top font-medium tabular-nums">
                              {line.quantity}
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {detail.notes ? (
                <p className="text-sm">
                  <span className="font-medium">Note: </span>
                  {detail.notes}
                </p>
              ) : null}

              {detail.attachments.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {detail.attachments.map((url, index) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm hover:bg-muted"
                    >
                      <Paperclip className="size-4" />
                      Attachment{" "}
                      {detail.attachments.length > 1 ? index + 1 : ""}
                    </a>
                  ))}
                </div>
              ) : null}

              <dl className="space-y-1.5 rounded-lg border px-4 py-3 text-sm">
                <Total label="Subtotal" value={detail.amounts.subtotal} />
                {charges.map(([label, value]) => (
                  <Total key={label} label={label} value={value} />
                ))}
                {detail.settlement && detail.settlementAmount != null ? (
                  <Total
                    label={
                      detail.settlement === "refund"
                        ? "Refund"
                        : "Balance Adjust"
                    }
                    value={detail.settlementAmount}
                  />
                ) : null}
                <div className="border-t pt-1.5">
                  <Total label="Amount" value={detail.amounts.total} strong />
                </div>
                {detail.refundNote ? (
                  <p className="text-xs text-muted-foreground">
                    {detail.refundNote}
                  </p>
                ) : null}
              </dl>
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

function Info({
  label,
  mono,
  children,
}: {
  label: string;
  mono?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn("mt-0.5 break-words font-medium", mono && "tabular-nums")}
      >
        {children}
      </dd>
    </div>
  );
}

function Total({
  label,
  value,
  strong,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4",
        strong && "font-semibold",
      )}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{money(value)}</dd>
    </div>
  );
}

/** Plain status text, no colours (list style, 2026-12-19). */
function StatusText({
  status,
  requestedByBuyer,
  className,
}: {
  status: string;
  requestedByBuyer: boolean;
  className?: string;
}) {
  return (
    <span className={cn("font-medium text-foreground", className)}>
      {statusLabel(status, requestedByBuyer)}
    </span>
  );
}

// The order lists' icon box, one look per label the list can show.
const STATUS_ICON: Record<string, { icon: LucideIcon; className: string }> = {
  Draft: {
    icon: FileText,
    className: "border-zinc-200 bg-zinc-50 text-zinc-600",
  },
  Pending: {
    icon: Clock,
    className: "border-amber-200 bg-amber-50 text-amber-700",
  },
  Approved: {
    icon: CheckCircle2,
    className: "border-blue-200 bg-blue-50 text-blue-700",
  },
  Collected: {
    icon: PackageCheck,
    className: "border-violet-200 bg-violet-50 text-violet-700",
  },
  Completed: {
    icon: CheckCircle2,
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  Rejected: {
    icon: XCircle,
    className: "border-red-200 bg-red-50 text-red-700",
  },
  Cancelled: {
    icon: XCircle,
    className: "border-zinc-200 bg-zinc-50 text-zinc-600",
  },
  "Cancel Order": {
    icon: Ban,
    className: "border-red-200 bg-red-50 text-red-700",
  },
};

/** The status as an icon for the phone list; screen readers get the label. */
function StatusIcon({
  status,
  requestedByBuyer,
}: {
  status: string;
  requestedByBuyer: boolean;
}) {
  const label = statusLabel(status, requestedByBuyer);
  const { icon: Icon, className } = STATUS_ICON[label] ?? STATUS_ICON.Pending;
  return (
    <span
      title={label}
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-md border",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      <span className="sr-only">{label}</span>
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

/**
 * The client's return list keeps statuses short: Pending, Approved,
 * Completed, Rejected. Collected (picked up, not settled yet), Cancelled,
 * Cancel Order (rules PDF) and the buyer's Draft are kept; Refund or
 * Balance Adjust shows in the return's details.
 */
function statusLabel(status: string, requestedByBuyer: boolean) {
  if (isCancelOrder(status, requestedByBuyer)) return "Cancel Order";
  switch (status) {
    case "processed":
    case "refunded":
    case "adjusted":
      return "Completed";
    case "approved":
      return "Approved";
    case "pending":
      return "Pending";
    case "collected":
      return "Collected";
    case "draft":
      return "Draft";
    case "rejected":
      return "Rejected";
    case "cancelled":
      return "Cancelled";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

/** "2 Items", "1 Item", or "Full Order" when a whole invoice came back. */
function itemsText(row: {
  itemCount: number;
  returnType: string;
  status: string;
  requestedByBuyer: boolean;
}) {
  if (
    row.returnType === "full" ||
    isCancelOrder(row.status, row.requestedByBuyer)
  ) {
    return "Full Order";
  }
  return `${row.itemCount} ${row.itemCount === 1 ? "Item" : "Items"}`;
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
