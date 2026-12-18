"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Inbox,
  Loader2,
  Printer,
  Receipt,
  Search,
  Share2,
  ShoppingCart,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PosInvoiceDialog } from "@/components/warehouse/pos-invoice-dialog";
import { cn } from "@/lib/utils";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import {
  Amount,
  Field,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
import { useIsMobile } from "@/hooks/use-mobile";
import { orpc } from "@/utils/orpc";
import type { SaleRow } from "./_components/sales-columns";

type SaleType = "all" | "pos" | "order" | "salesman";
type SaleStatus = "all" | "completed" | "due" | "cancelled";
type DateFilter = "today" | "this_week" | "this_month" | "all";

const WH = "/warehouse/dashboard";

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

const typeOptions = [
  { id: "pos", name: "POS" },
  { id: "order", name: "Order" },
  { id: "salesman", name: "Salesman" },
];

export default function WarehouseSalesPage() {
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateFilter>("all");
  const [saleType, setSaleType] = useState<SaleType>("all");
  const [status, setStatus] = useState<SaleStatus>("all");
  const [selectedSale, setSelectedSale] = useState<{
    kind: "pos" | "invoice";
    id: number;
  } | null>(null);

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

  const queryInput = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      dateRange,
      type: saleType,
      status,
      payment: "all" as const,
      page,
      limit: 20,
    }),
    [dateRange, saleType, status, debouncedSearch, page],
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["warehouseSales", "listSales", queryInput],
    queryFn: () => orpc.warehouseSales.listSales.call(queryInput),
  });

  const detailQuery = useQuery({
    queryKey: ["warehouseSales", "detail", selectedSale],
    queryFn: () =>
      orpc.warehouseSales.getSaleDetail.call({
        kind: selectedSale!.kind,
        id: selectedSale!.id,
      }),
    enabled: !!selectedSale,
  });

  const rows = (data?.rows ?? []) as SaleRow[];
  const pagination = data?.pagination;
  const totalPages = pagination?.totalPages ?? 1;
  const totalCount = pagination?.totalCount ?? 0;
  const showFrom = totalCount > 0 ? (page - 1) * 20 + 1 : 0;
  const showTo = Math.min(page * 20, totalCount);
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
    const exportRows = ((data?.exportRows ?? rows) as SaleRow[]).map((row) => ({
      Invoice: row.invoiceNumber,
      "Date & Time": formatDateTime(row.date),
      Customer: row.customerName,
      Phone: row.customerPhone ?? "",
      Type: row.typeLabel,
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
    link.download = `warehouse-sales-${dateRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [dateRange, data?.exportRows, rows]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Sales</h1>
        <div className="flex items-center gap-2">
          <Link
            href={`${WH}/pos`}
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
          onValueChange={filterChange((v) => setDateRange(v as DateFilter))}
        />
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={statusOptions}
          onValueChange={filterChange((v) => setStatus(v as SaleStatus))}
        />
        <FilterSelect
          compact={isMobile}
          label="Type"
          value={saleType}
          options={typeOptions}
          onValueChange={filterChange((v) => setSaleType(v as SaleType))}
        />
      </CatalogFilterPanel>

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
            {(detailQuery.data as any)?.basic?.invoiceNumber ?? "Loading..."}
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
              warehouseLabel={data?.warehouse?.label ?? "Warehouse"}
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
 * Invoice · Customer · Type · Total · Action: Date and Paid are gone
 * (client 2026-12-18). The whole row opens the detail.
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
        isMobile
          ? "table-fixed text-xs [&_td]:px-1.5 [&_th]:px-1.5"
          : undefined
      }
    >
      {isMobile ? (
        <colgroup>
          <col className="w-[30%]" />
          <col className="w-[24%]" />
          <col className="w-[18%]" />
          <col className="w-[16%]" />
          <col className="w-[12%]" />
        </colgroup>
      ) : null}
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableHead>Invoice</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Type</TableHead>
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
              className={cn(
                "font-medium tabular-nums",
                isMobile && "truncate",
              )}
              title={row.invoiceNumber}
            >
              {isMobile
                ? row.invoiceNumber.replace(/^INV-/, "")
                : row.invoiceNumber}
            </TableCell>
            <TableCell className={isMobile ? "truncate" : undefined}>
              <span
                className={cn("block font-medium", isMobile && "truncate")}
                title={row.customerName}
              >
                {row.customerName}
              </span>
              {isMobile ? null : (
                <span className="block text-xs text-muted-foreground">
                  {row.customerPhone || "No phone"}
                </span>
              )}
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className={cn(
                  "font-semibold",
                  isMobile && "px-1.5 text-[10px]",
                  typeBadgeClass(row.type),
                )}
              >
                {row.typeLabel}
              </Badge>
            </TableCell>
            <TableCell className="text-right font-semibold tabular-nums">
              <span
                className={row.due > 0 ? "text-amber-700" : undefined}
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
  return `\u09F3${(Number.isFinite(parsed) ? parsed : 0).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`;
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

function typeBadgeClass(type: string) {
  if (type === "pos")
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (type === "salesman") return "border-sky-200 bg-sky-50 text-sky-700";
  if (type === "pre_order")
    return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-rose-200 bg-rose-50 text-rose-700";
}

function SalesDetailPanel({
  detail,
  selectedSale,
  isMobile,
  warehouseLabel,
  onClose,
}: {
  detail: any;
  selectedSale: { kind: "pos" | "invoice"; id: number } | null;
  isMobile: boolean;
  warehouseLabel: string;
  onClose: () => void;
}) {
  const status = detail.statusKey ?? detail.status ?? "pending";
  const due = Number(detail.payment?.due ?? 0);
  const invoiceNum =
    detail.basic?.invoiceNumber ?? detail.basic?.orderNumber ?? "-";
  const [collectDueOpen, setCollectDueOpen] = useState(false);
  const [printInvoiceOpen, setPrintInvoiceOpen] = useState(false);
  const [printReceiptOpen, setPrintReceiptOpen] = useState(false);
  const [lastCollectedPayment, setLastCollectedPayment] = useState<{
    amount: number;
    paymentMethod: string;
    transactionRef?: string;
  } | null>(null);
  const queryClient = useQueryClient();

  const collectDueMutation = useMutation({
    mutationFn: (data: {
      amount: number;
      paymentMethod: "cash" | "bkash" | "nagad" | "bank";
      transactionRef?: string;
      note?: string;
    }) =>
      orpc.warehouseSales.collectDue.call({
        kind: selectedSale!.kind,
        id: selectedSale!.id,
        ...data,
      }),
    onSuccess: (_result, variables) => {
      toast.success("Payment collected successfully");
      setCollectDueOpen(false);
      setLastCollectedPayment({
        amount: variables.amount,
        paymentMethod: variables.paymentMethod,
        transactionRef: variables.transactionRef,
      });
      setPrintReceiptOpen(true);
      queryClient.invalidateQueries({
        queryKey: ["warehouseSales"],
      });
      if (selectedSale?.kind === "pos") {
        queryClient.invalidateQueries({
          queryKey: ["warehousePos", "invoice", selectedSale.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["warehousePos", "customers"],
        });
      }
    },
    onError: (error: any) => {
      toast.error(error?.message ?? "Failed to collect payment");
    },
  });

  const items: any[] = detail.items ?? [];
  const payment = detail.payment ?? {};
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
            statusPillClass(status),
          )}
        >
          {detail.status ?? status}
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
          <Panel title="Sales Information">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 sm:[&>div]:grid-cols-[6.5rem_minmax(0,1fr)]">
              <Field label="Invoice" mono>
                {invoiceNum}
              </Field>
              <Field label="Order Ref" mono>
                {detail.source?.orderId || "—"}
              </Field>
              <Field label="Customer">
                {detail.basic?.customerName ?? "—"}
                {detail.basic?.phone ? (
                  <span className="text-muted-foreground">
                    {" "}
                    ({detail.basic.phone})
                  </span>
                ) : null}
              </Field>
              <Field label="Source">{detail.basic?.salesType ?? "—"}</Field>
              <Field label="Invoice Date">
                {detail.basic?.date ? formatDateTime(detail.basic.date) : "—"}
              </Field>
              <Field label="Estimate Ref" mono>
                {detail.source?.estimateRef || "—"}
              </Field>
              <Field label="Salesman">
                {detail.basic?.salesman || "Not assigned"}
              </Field>
              <Field label="Status">{detail.status ?? status}</Field>
            </dl>
          </Panel>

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
                        <TableCell className="whitespace-normal align-top font-medium">
                          {item.product}
                          {isMobile && item.saleType
                            ? ` - ${item.saleType}`
                            : ""}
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
              {detail.paymentHistory?.length > 0 ? (
                <Table className={isMobile ? "text-xs" : undefined}>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.paymentHistory.map((p: any, i: number) => (
                      <TableRow key={`${p.date}-${i}`}>
                        <TableCell className="text-muted-foreground">
                          {formatDateTime(p.date)}
                        </TableCell>
                        <TableCell className="font-medium">{p.method}</TableCell>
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
        <Button
          className="gap-2"
          disabled={due <= 0}
          onClick={() => setCollectDueOpen(true)}
        >
          <Banknote className="size-4" />
          Collect Due
        </Button>
      </footer>

      <CollectDueDialog
        open={collectDueOpen}
        onOpenChange={setCollectDueOpen}
        dueAmount={due}
        invoiceNumber={invoiceNum}
        onCollect={(data) => collectDueMutation.mutate(data)}
        isPending={collectDueMutation.isPending}
      />

      {selectedSale?.kind === "pos" ? (
        <PosInvoiceDialog
          open={printInvoiceOpen}
          onOpenChange={setPrintInvoiceOpen}
          saleId={selectedSale.id}
        />
      ) : (
        // Online-order invoices open the client's invoice layout (2026-12-12).
        <InvoicePreviewDialog
          invoiceId={printInvoiceOpen && selectedSale ? selectedSale.id : null}
          onClose={() => setPrintInvoiceOpen(false)}
        />
      )}

      <PrintReceiptDialog
        open={printReceiptOpen}
        onOpenChange={setPrintReceiptOpen}
        invoiceNumber={invoiceNum}
        customerName={detail.basic?.customerName ?? "-"}
        warehouseLabel={warehouseLabel}
        payment={lastCollectedPayment}
        totalAmount={Number(detail.payment?.total ?? 0)}
        totalPaid={Number(detail.payment?.paid ?? 0)}
        totalDue={due}
      />
    </div>
  );
}

const paymentMethodOptions: {
  value: "cash" | "bkash" | "nagad" | "bank";
  label: string;
}[] = [
  { value: "cash", label: "Cash" },
  { value: "bkash", label: "bKash" },
  { value: "nagad", label: "Nagad" },
  { value: "bank", label: "Bank Transfer" },
];

function CollectDueDialog({
  open,
  onOpenChange,
  dueAmount,
  invoiceNumber,
  onCollect,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dueAmount: number;
  invoiceNumber: string;
  onCollect: (data: {
    amount: number;
    paymentMethod: "cash" | "bkash" | "nagad" | "bank";
    transactionRef?: string;
    note?: string;
  }) => void;
  isPending: boolean;
}) {
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "cash" | "bkash" | "nagad" | "bank"
  >("cash");
  const [transactionRef, setTransactionRef] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setAmount("");
      setPaymentMethod("cash");
      setTransactionRef("");
      setNote("");
    }
  }, [open]);

  const parsedAmount = Number(amount);
  const isValidAmount =
    amount !== "" &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount <= dueAmount;
  const showRefField = paymentMethod !== "cash";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) return;
    onCollect({
      amount: parsedAmount,
      paymentMethod,
      transactionRef: transactionRef.trim() || undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Banknote className="h-5 w-5 text-emerald-600" />
            Collect Due Payment
          </DialogTitle>
          <DialogDescription>
            Collect outstanding balance for{" "}
            <span className="font-semibold text-foreground">
              {invoiceNumber}
            </span>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border bg-muted/30 px-4 py-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Outstanding Due</span>
              <span className="font-mono text-lg font-bold text-red-600">
                {money(dueAmount)}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="collect-method">Payment Method</Label>
            <div className="grid grid-cols-4 gap-1.5">
              {paymentMethodOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPaymentMethod(opt.value)}
                  className={cn(
                    "rounded-md border px-2 py-2 text-xs font-medium transition-all",
                    paymentMethod === opt.value
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-background text-muted-foreground hover:bg-muted",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="collect-amount">Amount</Label>
              <button
                type="button"
                onClick={() => setAmount(String(dueAmount))}
                className="text-[11px] font-medium text-emerald-600 hover:text-emerald-700 hover:underline"
              >
                Collect Full Amount
              </button>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                ৳
              </span>
              <Input
                id="collect-amount"
                type="number"
                step="0.01"
                min="0.01"
                max={dueAmount}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="pl-7 font-mono tabular-nums"
                autoFocus
              />
            </div>
            {amount !== "" && !isValidAmount && (
              <p className="text-xs text-red-500">
                {parsedAmount > dueAmount
                  ? `Cannot exceed due amount of ${money(dueAmount)}`
                  : "Enter a valid amount"}
              </p>
            )}
          </div>

          {showRefField && (
            <div className="space-y-2">
              <Label htmlFor="collect-ref">
                Transaction Reference
                <span className="ml-1 text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="collect-ref"
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                placeholder={
                  paymentMethod === "bkash" || paymentMethod === "nagad"
                    ? "Transaction ID"
                    : "Reference number"
                }
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="collect-note">
              Note
              <span className="ml-1 text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="collect-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note..."
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!isValidAmount || isPending}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Collecting...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Collect {amount ? money(parsedAmount) : "Payment"}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function printContent(html: string) {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.top = "-10000px";
  iframe.style.left = "-10000px";
  iframe.style.width = "0";
  iframe.style.height = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;

  doc.open();
  doc.write(html);
  doc.close();

  iframe.onload = () => {
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 250);
  };
}

function formatPrintDate(value: string | Date | null | undefined) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-BD", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPrintTime(value: string | Date | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildPrintStyles() {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; font-size: 12px; color: #1a1a1a; padding: 16px; max-width: 380px; margin: 0 auto; }
    .header { text-align: center; padding-bottom: 12px; border-bottom: 2px solid #333; margin-bottom: 12px; }
    .header h1 { font-size: 16px; font-weight: 700; margin-bottom: 2px; }
    .header p { font-size: 11px; color: #666; }
    .doc-type { text-align: center; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin: 8px 0; padding: 4px 0; border-top: 1px dashed #ccc; border-bottom: 1px dashed #ccc; }
    .info-row { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 2px; }
    .info-row .label { color: #666; }
    .info-row .value { font-weight: 600; }
    .divider { border: none; border-top: 1px dashed #ccc; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { text-align: left; padding: 4px 0; border-bottom: 1px solid #ccc; font-weight: 600; font-size: 10px; color: #666; text-transform: uppercase; }
    th.right, td.right { text-align: right; }
    td { padding: 4px 0; border-bottom: 1px solid #f0f0f0; }
    .summary-row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 12px; }
    .summary-row.total { font-weight: 700; font-size: 14px; border-top: 1px solid #333; padding-top: 6px; margin-top: 4px; }
    .summary-row.due { color: #dc2626; font-weight: 700; }
    .summary-row.paid { color: #16a34a; }
    .payment-history { margin-top: 6px; }
    .payment-history h3 { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #666; margin-bottom: 4px; }
    .payment-entry { display: flex; justify-content: space-between; font-size: 11px; padding: 2px 0; border-bottom: 1px solid #f5f5f5; }
    .payment-entry .date { color: #666; min-width: 80px; }
    .payment-entry .method { flex: 1; text-align: center; }
    .payment-entry .amount { font-weight: 600; text-align: right; min-width: 70px; }
    .footer { text-align: center; margin-top: 16px; padding-top: 10px; border-top: 1px dashed #ccc; font-size: 10px; color: #999; }
    .highlight-box { border: 2px solid #333; border-radius: 4px; padding: 8px; margin: 8px 0; text-align: center; }
    .highlight-box .big { font-size: 18px; font-weight: 700; }
    .highlight-box .sub { font-size: 11px; color: #666; margin-top: 2px; }
    @media print { body { padding: 0; } }
  `;
}

function PrintReceiptDialog({
  open,
  onOpenChange,
  invoiceNumber,
  customerName,
  warehouseLabel,
  payment,
  totalAmount,
  totalPaid,
  totalDue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceNumber: string;
  customerName: string;
  warehouseLabel: string;
  payment: {
    amount: number;
    paymentMethod: string;
    transactionRef?: string;
  } | null;
  totalAmount: number;
  totalPaid: number;
  totalDue: number;
}) {
  const [isSharing, setIsSharing] = useState(false);

  if (!payment) return null;

  const methodLabel =
    payment.paymentMethod === "bkash"
      ? "bKash"
      : payment.paymentMethod === "nagad"
        ? "Nagad"
        : payment.paymentMethod === "bank"
          ? "Bank Transfer"
          : "Cash";

  const buildReceiptHtml =
    () => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Payment Receipt</title><style>${buildPrintStyles()}</style></head><body>
      <div class="header">
        <h1>${warehouseLabel}</h1>
      </div>
      <div class="doc-type">Payment Receipt</div>
      <div class="info-row"><span class="label">Receipt Date</span><span class="value">${formatPrintDate(new Date())} ${formatPrintTime(new Date())}</span></div>
      <div class="info-row"><span class="label">Invoice Ref</span><span class="value">${invoiceNumber}</span></div>
      <div class="info-row"><span class="label">Customer</span><span class="value">${customerName}</span></div>
      <hr class="divider">
      <div class="highlight-box">
        <div class="sub">Amount Collected</div>
        <div class="big">${money(payment.amount)}</div>
        <div class="sub">${methodLabel}${payment.transactionRef ? ` • Ref: ${payment.transactionRef}` : ""}</div>
      </div>
      <hr class="divider">
      <div class="summary-row"><span>Invoice Total</span><span>${money(totalAmount)}</span></div>
      <div class="summary-row paid"><span>Total Paid</span><span>${money(totalPaid + payment.amount)}</span></div>
      <div class="summary-row due"><span>Remaining Due</span><span>${money(Math.max(0, totalDue - payment.amount))}</span></div>
      <div class="footer">
        <p>This is a computer-generated receipt.</p>
        <p style="margin-top:4px">${formatPrintDate(new Date())} ${formatPrintTime(new Date())}</p>
      </div>
    </body></html>`;

  const handlePrint = () => {
    printContent(buildReceiptHtml());
  };

  const handleShare = async () => {
    setIsSharing(true);
    try {
      const { default: html2canvas } = await import("html2canvas-pro");

      // Use an iframe for proper HTML rendering (same approach as print)
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.top = "-10000px";
      iframe.style.left = "-10000px";
      iframe.style.width = "380px";
      iframe.style.height = "auto";
      iframe.style.border = "none";
      document.body.appendChild(iframe);

      const iframeDoc =
        iframe.contentDocument || iframe.contentWindow?.document;
      if (!iframeDoc) throw new Error("Could not access iframe document");

      iframeDoc.open();
      iframeDoc.write(buildReceiptHtml());
      iframeDoc.close();

      // Wait for iframe content to render
      await new Promise<void>((resolve) => {
        iframe.onload = () => resolve();
        // Fallback timeout in case onload doesn't fire
        setTimeout(resolve, 500);
      });

      // Capture the iframe body as canvas
      const canvas = await html2canvas(iframeDoc.body, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        width: 380,
      });
      document.body.removeChild(iframe);

      // Convert canvas to blob via dataURL (more reliable than toBlob)
      const dataUrl = canvas.toDataURL("image/png");
      const response = await fetch(dataUrl);
      const blob = await response.blob();

      const fileName = `Receipt-${invoiceNumber}-${new Date().toISOString().slice(0, 10)}.png`;
      const file = new File([blob], fileName, { type: "image/png" });

      // Try native Web Share API first (works on mobile + modern desktop)
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `Payment Receipt - ${invoiceNumber}`,
          text: `Payment receipt for ${invoiceNumber}. Amount collected: ${money(payment.amount)} via ${methodLabel}.`,
          files: [file],
        });
        toast.success("Receipt shared successfully");
      } else {
        // Fallback: download the image
        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = fileName;
        link.click();
        toast.success("Receipt image downloaded");
      }
    } catch (error: any) {
      // User cancelled the share dialog — not an error
      if (error?.name === "AbortError") return;
      console.error("Share failed:", error);
      toast.error("Failed to share receipt");
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-emerald-600" />
            Payment Collected
          </DialogTitle>
          <DialogDescription>
            Due payment has been recorded. Would you like to print or share the
            receipt?
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          <div className="rounded-lg border-2 border-emerald-200 bg-emerald-50/50 p-4 text-center">
            <p className="text-xs text-emerald-600 font-medium">
              Amount Collected
            </p>
            <p className="text-2xl font-bold text-emerald-700 mt-1 font-mono tabular-nums">
              {money(payment.amount)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {methodLabel}
              {payment.transactionRef
                ? ` • Ref: ${payment.transactionRef}`
                : ""}
            </p>
          </div>

          <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Invoice</span>
              <span className="font-mono text-xs font-semibold">
                {invoiceNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Invoice Total</span>
              <span className="tabular-nums">{money(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-600">
              <span>Total Paid</span>
              <span className="font-medium tabular-nums">
                {money(totalPaid + payment.amount)}
              </span>
            </div>
            {totalDue - payment.amount > 0 && (
              <div className="flex justify-between text-red-600">
                <span>Remaining Due</span>
                <span className="font-semibold tabular-nums">
                  {money(totalDue - payment.amount)}
                </span>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleShare}
              disabled={isSharing}
              className="gap-2"
            >
              {isSharing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              {isSharing ? "Sharing..." : "Share"}
            </Button>
            <Button
              type="button"
              onClick={() => {
                handlePrint();
                onOpenChange(false);
              }}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" />
              Print
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function statusPillClass(status: string) {
  if (status === "completed") return "bg-emerald-50 text-emerald-700";
  if (status === "cancelled" || status === "rejected")
    return "bg-red-50 text-red-700";
  return "bg-amber-50 text-amber-700";
}
