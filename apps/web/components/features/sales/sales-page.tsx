"use client";

import { type QueryKey, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Inbox,
  Loader2,
  Printer,
  ShoppingCart,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import {
  type OverviewPeriod,
  PerformanceOverview,
} from "@/components/features/purchases/performance-overview";
import {
  Amount,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
import { SaleInfo } from "@/components/features/sales/sale-info";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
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
import type { orpc } from "@/utils/orpc";

export type SaleStatusFilter = "all" | "completed" | "due" | "cancelled";
export type SaleDateFilter = "today" | "this_week" | "this_month" | "all";

/** What the list asks for, whichever side of the platform sells. */
export type SalesListInput = {
  search?: string;
  dateRange: SaleDateFilter;
  /** One of the page's Type options, or "all". */
  type: string;
  status: SaleStatusFilter;
  page: number;
  limit: number;
};

export type SaleRow = {
  key: string;
  kind: "pos" | "invoice";
  id: number;
  invoiceNumber: string;
  date: string | Date;
  customerName: string;
  customerPhone: string | null;
  typeLabel: string;
  itemCount: number;
  total: number;
  paid: number;
  due: number;
  statusLabel: string;
};

export type SalesListResult = {
  rows: SaleRow[];
  /** Every row of the filters, for Export Report. */
  exportRows: SaleRow[];
  totalCount: number;
  totalPages: number;
};

export type SaleRef = Pick<SaleRow, "kind" | "id">;

/** The same for a wholesaler and a retailer (one server helper builds it). */
export type SaleDetail = Awaited<
  ReturnType<typeof orpc.warehouseSales.getSaleDetail.call>
>;

type SalesOverview = Awaited<
  ReturnType<typeof orpc.warehouseSales.getSalesOverview.call>
>;

type SalesPageProps = {
  posHref: string;
  typeOptions: Array<{ id: string; name: string }>;
  /** Export Report saves as `<exportName>-<date range>.csv`. */
  exportName: string;
  listKey: (input: SalesListInput) => QueryKey;
  loadList: (input: SalesListInput) => Promise<SalesListResult>;
  overviewKey: (period: OverviewPeriod) => QueryKey;
  loadOverview: (period: OverviewPeriod) => Promise<SalesOverview>;
  detailKey: (sale: SaleRef) => QueryKey;
  loadDetail: (sale: SaleRef) => Promise<SaleDetail>;
};

// 30 rows on every list (client 2026-12-21).
const PAGE_SIZE = 30;

const dateOptions = [
  { id: "today", name: "Today" },
  { id: "this_week", name: "This Week" },
  { id: "this_month", name: "This Month" },
];

const statusOptions = [
  { id: "completed", name: "Completed" },
  { id: "due", name: "Due" },
  { id: "cancelled", name: "Cancelled" },
];

/**
 * The Sales list and its View, one page for the wholesaler and the retailer
 * so the two never differ (user 2026-12-23).
 */
export function SalesPage({
  posHref,
  typeOptions,
  exportName,
  listKey,
  loadList,
  overviewKey,
  loadOverview,
  detailKey,
  loadDetail,
}: SalesPageProps) {
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState<SaleDateFilter>("all");
  const [saleType, setSaleType] = useState("all");
  const [status, setStatus] = useState<SaleStatusFilter>("all");
  const [selectedSale, setSelectedSale] = useState<SaleRef | null>(null);
  // Yearly (the last 12 months) first, as on Purchase Orders.
  const [period, setPeriod] = useState<OverviewPeriod>("year");
  // Reports link here with ?invoice=<number>: find that sale and open it.
  const [linkedInvoice, setLinkedInvoice] = useState("");

  useEffect(() => {
    const invoiceNo = new URLSearchParams(window.location.search).get(
      "invoice",
    );
    if (!invoiceNo) return;
    setSearch(invoiceNo);
    setLinkedInvoice(invoiceNo);
  }, []);

  const timerRef = useRef<ReturnType<typeof setTimeout>>(null);
  useEffect(() => {
    timerRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [search]);

  const queryInput = useMemo<SalesListInput>(
    () => ({
      search: debouncedSearch || undefined,
      dateRange,
      type: saleType,
      status,
      page,
      limit: PAGE_SIZE,
    }),
    [dateRange, saleType, status, debouncedSearch, page],
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: listKey(queryInput),
    queryFn: () => loadList(queryInput),
  });

  const overview = useQuery({
    queryKey: overviewKey(period),
    queryFn: () => loadOverview(period),
    placeholderData: (previous) => previous,
  });

  const detailQuery = useQuery({
    queryKey: detailKey(selectedSale ?? { kind: "pos", id: 0 }),
    queryFn: () => loadDetail(selectedSale!),
    enabled: !!selectedSale,
  });

  const rows = data?.rows ?? [];
  const totalPages = data?.totalPages ?? 1;
  const totalCount = data?.totalCount ?? 0;

  useEffect(() => {
    if (!linkedInvoice) return;
    const linked = data?.rows.find(
      (row) => row.invoiceNumber === linkedInvoice,
    );
    if (!linked) return;
    setSelectedSale({ kind: linked.kind, id: linked.id });
    setLinkedInvoice("");
  }, [data?.rows, linkedInvoice]);

  const showFrom = totalCount > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const showTo = Math.min(page * PAGE_SIZE, totalCount);
  const hasFilters =
    Boolean(search) ||
    dateRange !== "all" ||
    saleType !== "all" ||
    status !== "all";
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };

  const exportReport = useCallback(() => {
    const exportRows = (data?.exportRows ?? []).map((row) => ({
      Invoice: row.invoiceNumber,
      "Date & Time": formatDateTime(row.date),
      Customer: row.customerName,
      Phone: row.customerPhone ?? "",
      Type: row.typeLabel,
      Items: row.itemCount,
      Total: row.total,
      Paid: row.paid,
      Due: row.due,
      Status: row.statusLabel,
    }));

    if (exportRows.length === 0) return;

    const headers = Object.keys(exportRows[0]);
    const csv = [
      headers.join(","),
      ...exportRows.map((row) =>
        headers
          .map(
            (header) =>
              `"${String(row[header as keyof typeof row]).replace(/"/g, '""')}"`,
          )
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${exportName}-${dateRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [dateRange, data?.exportRows, exportName]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Sales</h1>
        <div className="flex items-center gap-2">
          <Link
            href={posHref}
            className="inline-flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            <ShoppingCart className="h-4 w-4" />
            POS Sale
          </Link>
          <Button
            variant="outline"
            onClick={exportReport}
            disabled={rows.length === 0}
            className="h-9 gap-2"
            aria-label="Export report"
          >
            <Download className="h-4 w-4" />
            <span className="max-sm:hidden">Export Report</span>
          </Button>
        </div>
      </header>

      {/* The Purchase Orders filter panel (client 2026-12-18). */}
      <CatalogFilterPanel
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by invoice, customer or phone"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setDateRange("all");
          setSaleType("all");
          setStatus("all");
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={dateRange}
          options={dateOptions}
          onValueChange={filterChange((v) => setDateRange(v as SaleDateFilter))}
        />
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={statusOptions}
          onValueChange={filterChange((v) => setStatus(v as SaleStatusFilter))}
        />
        <FilterSelect
          compact={isMobile}
          label="Type"
          value={saleType}
          options={typeOptions}
          onValueChange={filterChange(setSaleType)}
        />
      </CatalogFilterPanel>

      {/* As on Purchase Orders: on a phone it makes room for the results. */}
      {isMobile && search.trim() ? null : (
        <PerformanceOverview
          subject="Sales"
          data={
            overview.data && {
              ...overview.data.kpi,
              value: overview.data.kpi.totalSalesValue,
              orders: overview.data.kpi.salesOrders,
              trend: overview.data.trend,
            }
          }
          isError={overview.isError}
          period={period}
          onPeriodChange={setPeriod}
        />
      )}

      <section
        aria-label="Sales list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        {isLoading ? (
          <TableSkeleton />
        ) : isError ? (
          <EmptyState
            icon={AlertCircle}
            title="Failed to load sales"
            description="Try refreshing or adjusting your filters."
            action={<Button onClick={() => refetch()}>Retry</Button>}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No sales found"
            description={
              hasFilters
                ? "No sales match these filters."
                : "POS sales and order invoices will appear here."
            }
          />
        ) : (
          <SalesTable
            rows={rows}
            isMobile={isMobile}
            onOpen={(row) => setSelectedSale({ kind: row.kind, id: row.id })}
          />
        )}

        {!isLoading && !isError && totalCount > 0 && (
          <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {showFrom}-{showTo} of {totalCount}
            </span>
            {totalPages > 1 ? (
              <nav aria-label="Pages" className="flex items-center gap-2">
                <span className="tabular-nums">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" />
                </Button>
              </nav>
            ) : null}
          </footer>
        )}
      </section>

      {/* Not a new page: nothing is edited here (client 2026-12-18). Full
          screen on phone, a compact modal on desktop. */}
      <Dialog
        open={!!selectedSale}
        onOpenChange={(open) => {
          if (!open) setSelectedSale(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className={
            isMobile
              ? "top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 ring-0 sm:max-w-none"
              : "flex h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
          }
        >
          <DialogTitle className="sr-only">Sales Detail</DialogTitle>
          <DialogDescription className="sr-only">
            {detailQuery.data?.basic.invoiceNumber ?? "Loading..."}
          </DialogDescription>
          {detailQuery.isLoading ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading sale details...
            </div>
          ) : detailQuery.isError || !detailQuery.data ? (
            <div className="grid flex-1 place-items-center px-6 text-center">
              <div>
                <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
                <h3 className="mt-3 text-sm font-semibold">
                  Detail unavailable
                </h3>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => setSelectedSale(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : (
            <SalesDetailPanel
              detail={detailQuery.data}
              selectedSale={selectedSale}
              isMobile={isMobile}
              onClose={() => setSelectedSale(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="divide-y">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <div className="h-4 w-36 animate-pulse rounded bg-muted" />
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-4 w-20 animate-pulse rounded bg-muted" />
          <div className="ml-auto h-4 w-16 animate-pulse rounded bg-muted" />
          <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
          <div className="h-7 w-20 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

/**
 * Invoice · Customer · Items · Total · Action: Date and Paid are gone
 * (client 2026-12-18), Items took the place of Type (client 2026-12-21; the
 * Type filter stays). The whole row opens the detail.
 */
function SalesTable({
  rows,
  isMobile,
  onOpen,
}: {
  rows: SaleRow[];
  isMobile: boolean;
  onOpen: (row: SaleRow) => void;
}) {
  return (
    <Table
      className={
        isMobile ? "table-fixed text-xs [&_td]:px-1.5 [&_th]:px-1.5" : undefined
      }
    >
      {isMobile ? (
        <colgroup>
          {/* Wide enough for the whole invoice number, e.g. 261221-1-00011. */}
          <col className="w-[37%]" />
          <col className="w-[24%]" />
          <col className="w-[13%]" />
          <col className="w-[15%]" />
          <col className="w-[11%]" />
        </colgroup>
      ) : null}
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableHead>Invoice</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead className="text-right">Items</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="text-right">
            {isMobile ? <span className="sr-only">Action</span> : "Action"}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.key}
            className="cursor-pointer"
            onClick={() => onOpen(row)}
          >
            <TableCell
              className={cn("tabular-nums", isMobile && "truncate")}
              title={row.invoiceNumber}
            >
              {isMobile
                ? row.invoiceNumber.replace(/^INV-/, "")
                : row.invoiceNumber}
            </TableCell>
            {/* Name only, no phone (user 2026-12-19); search still finds
                a phone. */}
            <TableCell className="truncate" title={row.customerName}>
              {row.customerName}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.itemCount}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {/* An amber total = money still due (user 2026-12-19). */}
              <span
                className={cn("font-medium", row.due > 0 && "text-amber-700")}
                title={row.due > 0 ? `${money(row.due)} due` : undefined}
              >
                {isMobile
                  ? row.total.toLocaleString("en-IN", {
                      maximumFractionDigits: 0,
                    })
                  : money(row.total)}
              </span>
            </TableCell>
            <TableCell className="text-right">
              <button
                type="button"
                aria-label={`View ${row.invoiceNumber}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(row);
                }}
                className={cn(
                  "inline-flex items-center justify-center rounded-md border bg-background font-medium transition-colors hover:bg-muted",
                  isMobile ? "size-7" : "h-8 px-2.5 text-xs",
                )}
              >
                {isMobile ? <Eye className="size-3.5" /> : "View"}
              </button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-[320px] place-items-center px-6 text-center">
      <div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="mt-3 font-semibold">{title}</h3>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          {description}
        </p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

function money(value: string | number | null | undefined) {
  const parsed = typeof value === "number" ? value : Number(value || 0);
  const amount = Number.isFinite(parsed) ? parsed : 0;
  const text = Math.abs(amount).toLocaleString("en-BD", {
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? "− " : ""}৳${text}`;
}

function formatDateTime(value: string | Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  const now = new Date();
  const startToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startYesterday = startToday - 24 * 60 * 60 * 1000;
  const saleDay = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
  const timeLabel = date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (saleDay === startToday) return `Today ${timeLabel}`;
  if (saleDay === startYesterday) return "Yesterday";
  return date.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function SalesDetailPanel({
  detail,
  selectedSale,
  isMobile,
  onClose,
}: {
  detail: SaleDetail;
  selectedSale: SaleRef | null;
  isMobile: boolean;
  onClose: () => void;
}) {
  const { basic, items, payment } = detail;
  const due = Number(payment.due);
  const invoiceNum = basic.invoiceNumber;
  const [printInvoiceOpen, setPrintInvoiceOpen] = useState(false);

  const num = (value: unknown) => Number(value ?? 0) || 0;

  // Laid out like the Purchase Order detail (client 2026-12-18).
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold">
          {invoiceNum}
        </h2>
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
            statusPillClass(detail.statusKey),
          )}
        >
          {detail.status}
        </span>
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
          <SaleInfo
            data={{
              id: invoiceNum,
              customer: basic.customerName,
              customerCode: basic.customerCode,
              mobile: basic.phone,
              date: basic.date,
              reference: basic.reference,
              location: basic.location,
              payment: basic.payment,
              status: detail.status,
            }}
          />

          <Panel title="Product Details" flush>
            {items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                No items found.
              </p>
            ) : (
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
                    {/* Product ID first, as on the Purchase Order detail. */}
                    {isMobile ? null : <TableHead>Product ID</TableHead>}
                    <TableHead>Product</TableHead>
                    <TableHead>Variant</TableHead>
                    {isMobile ? null : (
                      <TableHead className="text-right">Qty</TableHead>
                    )}
                    <TableHead className="text-right">Rate</TableHead>
                    {isMobile ? null : (
                      <TableHead className="text-right">Value</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item, index) => {
                    const variant =
                      item.variant && item.variant !== "N/A"
                        ? item.variant
                        : "—";
                    return (
                      <TableRow key={`${item.product}-${index}`}>
                        {isMobile ? null : (
                          <TableCell className="align-top tabular-nums text-muted-foreground">
                            {item.productCode || "—"}
                          </TableCell>
                        )}
                        <TableCell className="whitespace-normal align-top font-medium">
                          {item.product}
                          {item.saleType ? ` - ${item.saleType}` : ""}
                          {isMobile && item.productCode ? (
                            <span className="block font-normal tabular-nums text-muted-foreground">
                              {item.productCode}
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell className="whitespace-normal align-top text-muted-foreground">
                          {variant}
                        </TableCell>
                        {isMobile ? (
                          // Phone: the rate with "× 2 Cylinder" under it, as
                          // on the PO detail (client mobile document).
                          <TableCell className="text-right align-top tabular-nums">
                            {money(item.price)}
                            <span className="block whitespace-nowrap text-muted-foreground">
                              × {item.quantity}
                              {item.unit
                                ? ` ${item.unit.charAt(0).toUpperCase()}${item.unit.slice(1)}`
                                : ""}
                            </span>
                          </TableCell>
                        ) : (
                          <>
                            <TableCell className="text-right align-top tabular-nums">
                              {item.quantity}
                            </TableCell>
                            <TableCell className="text-right align-top tabular-nums">
                              {money(item.price)}
                            </TableCell>
                            <TableCell className="text-right align-top font-medium tabular-nums">
                              {money(item.total)}
                            </TableCell>
                          </>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
            <dl className="space-y-1 border-t px-4 py-3 text-sm md:ml-auto md:w-80">
              <Amount label="Subtotal" value={num(payment.subtotal)} />
              <Amount label="Discount" value={-num(payment.discount)} />
              <Amount label="VAT" value={num(payment.vat)} />
              <Amount label="Delivery Charge" value={num(payment.delivery)} />
              <Amount label="Other Charge" value={num(payment.other)} />
              <Amount label="Grand Total" value={num(payment.total)} total />
            </dl>
          </Panel>

          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
            <Panel title="Payment History" flush>
              {detail.paymentHistory.length > 0 ? (
                <Table className={isMobile ? "text-xs" : undefined}>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.paymentHistory.map((p, i) => (
                      <TableRow key={`${p.date}-${i}`}>
                        <TableCell className="text-muted-foreground">
                          {formatDateTime(p.date)}
                        </TableCell>
                        <TableCell className="font-medium">
                          {p.method}
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {money(p.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  No payment has been recorded yet.
                </p>
              )}
            </Panel>
            <Panel title="Payment Summary">
              <dl className="space-y-1 text-sm">
                <Amount label="Grand Total" value={num(payment.total)} />
                {num(payment.returned) > 0 ? (
                  <Amount label="Returned" value={-num(payment.returned)} />
                ) : null}
                <Amount label="Paid Amount" value={num(payment.paid)} />
                <Amount
                  label="Balance Amount"
                  value={due}
                  total
                  emphasis={due > 0}
                />
              </dl>
            </Panel>
          </div>

          {detail.cancelReason ? (
            <p className="text-sm">
              <span className="font-medium">Cancel reason: </span>
              {detail.cancelReason}
            </p>
          ) : null}
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-end gap-2 border-t bg-background px-4 py-3">
        <Button
          variant="outline"
          className="gap-2"
          onClick={() => setPrintInvoiceOpen(true)}
        >
          <Printer className="size-4" />
          {selectedSale?.kind === "pos" ? "Print / Share" : "Print Invoice"}
        </Button>
      </footer>

      {/* POS and online-order invoices both open the client's A4 invoice. */}
      <InvoicePreviewDialog
        invoiceId={
          printInvoiceOpen && selectedSale && selectedSale.kind !== "pos"
            ? selectedSale.id
            : null
        }
        posSaleId={
          printInvoiceOpen && selectedSale?.kind === "pos"
            ? selectedSale.id
            : null
        }
        onClose={() => setPrintInvoiceOpen(false)}
      />
    </div>
  );
}

function statusPillClass(status: string) {
  if (status === "completed") return "bg-emerald-50 text-emerald-700";
  if (status === "cancelled" || status === "rejected")
    return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-700";
}
