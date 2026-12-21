"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Printer,
  ShoppingCart,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { SaleInfo } from "@/components/features/sales/sale-info";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

function money(value: string | number | null | undefined) {
  return new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));
}

/** "Bengal · 12 KG cylinder" → "12KG": the size, as the client shows it. */
function variantSize(label: string | null | undefined) {
  const match = label?.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  return match ? `${match[1]}${match[2].toUpperCase()}` : label || "—";
}

function capitalize(value: string | null | undefined) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

type SaleSource = "all" | "pos" | "online";
type SaleStatus = "all" | "completed" | "due" | "cancelled";

// 30 rows on every list (client 2026-12-21).
const PAGE_SIZE = 30;

// The same filters as the wholesaler's Sales (client 2026-12-21).
const DATE_RANGES = [
  { id: "today", name: "Today" },
  { id: "this_week", name: "This Week" },
  { id: "this_month", name: "This Month" },
];

const STATUSES = [
  { id: "completed", name: "Completed" },
  { id: "due", name: "Due" },
  { id: "cancelled", name: "Cancelled" },
];

const SOURCES = [
  { id: "pos", name: "POS" },
  { id: "online", name: "Online Order" },
];

/** First day of the picked range as YYYY-MM-DD; a week starts on Sunday. */
function rangeStart(range: string) {
  const now = new Date();
  const day =
    range === "today"
      ? now.getDate()
      : range === "this_week"
        ? now.getDate() - now.getDay()
        : range === "this_month"
          ? 1
          : null;
  if (day === null) return undefined;
  const start = new Date(now.getFullYear(), now.getMonth(), day);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}`;
}

/**
 * The retailer's Sales list, laid out like the wholesaler's (client
 * 2026-12-21): no KPI cards; Invoice, Customer, Items, Total, View.
 */
export default function RetailerSalesPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), 300);
  const [source, setSource] = useState<SaleSource>("all");
  const [status, setStatus] = useState<SaleStatus>("all");
  const [dateRange, setDateRange] = useState("all");
  const [selectedSaleId, setSelectedSaleId] = useState<number | null>(null);
  const isMobile = useIsMobile();
  const [linkedInvoiceNo, setLinkedInvoiceNo] = useState("");
  const [collectOpen, setCollectOpen] = useState(false);
  const collectRequestId = useRef<string | null>(null);
  const [collectForm, setCollectForm] = useState({
    amount: "",
    paymentMethod: "cash" as "cash" | "bank" | "online",
    transactionRef: "",
    note: "",
  });
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  const input = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      source,
      status,
      dateFrom: rangeStart(dateRange),
      page,
      limit: PAGE_SIZE,
    }),
    [dateRange, debouncedSearch, page, source, status],
  );
  const salesQuery = useQuery(
    orpc.retailerPos.listSales.queryOptions({ input }),
  );
  // The client invoice, as Payment History opens it (Image, Print, PDF).
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [onlineInvoiceId, setOnlineInvoiceId] = useState<number | null>(null);
  const detailQuery = useQuery({
    ...orpc.retailerPos.getSale.queryOptions({
      input: { saleId: selectedSaleId ?? 0 },
    }),
    enabled: selectedSaleId !== null,
  });

  useEffect(() => {
    const invoiceNo = new URLSearchParams(window.location.search).get(
      "invoice",
    );

    if (invoiceNo) {
      setSearch(invoiceNo);
      setPage(1);
      setLinkedInvoiceNo(invoiceNo);
    }
  }, []);

  useEffect(() => {
    if (!linkedInvoiceNo) {
      return;
    }

    const linkedSale = salesQuery.data?.rows.find(
      (row) => row.invoiceNo === linkedInvoiceNo && row.kind === "pos",
    );

    if (linkedSale) {
      setSelectedSaleId(linkedSale.id);
      setLinkedInvoiceNo("");
    }
  }, [linkedInvoiceNo, salesQuery.data?.rows]);

  const collectMutation = useMutation({
    mutationFn: () => {
      collectRequestId.current ||= crypto.randomUUID();
      return orpc.retailerPos.collectDue.call({
        saleId: selectedSaleId!,
        idempotencyKey: collectRequestId.current,
        amount: Number(collectForm.amount),
        paymentMethod: collectForm.paymentMethod,
        transactionRef: collectForm.transactionRef || undefined,
        note: collectForm.note || undefined,
      });
    },
    onSuccess: () => {
      collectRequestId.current = null;
      toast.success("Outstanding payment recorded");
      setCollectOpen(false);
      setCollectForm({
        amount: "",
        paymentMethod: "cash",
        transactionRef: "",
        note: "",
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listSales.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.getSale.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listReceivables.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });
  const voidMutation = useMutation({
    mutationFn: () =>
      orpc.retailerPos.voidSale.call({
        saleId: selectedSaleId!,
        reason: voidReason,
      }),
    onSuccess: () => {
      toast.success("Sale voided and stock restored");
      setVoidOpen(false);
      setVoidReason("");
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.listSales.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.getSale.key(),
      });
      queryClient.invalidateQueries({
        queryKey: orpc.retailerPos.getCatalog.key(),
      });
    },
    onError: (error) => toast.error(error.message),
  });

  const rows = salesQuery.data?.rows ?? [];
  const totalCount = salesQuery.data?.pagination.total ?? 0;
  const totalPages = salesQuery.data?.pagination.pages ?? 1;
  const hasFilters =
    Boolean(search) ||
    dateRange !== "all" ||
    source !== "all" ||
    status !== "all";
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  // A counter sale opens its detail; an online order opens its invoice.
  const openRow = (row: (typeof rows)[number]) =>
    row.kind === "pos"
      ? setSelectedSaleId(row.id)
      : setOnlineInvoiceId(row.id);

  const saleDetailBody = (
    <>
      {detailQuery.isLoading ? (
        <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin" />
      ) : (
        detailQuery.data && (
          <div className="space-y-5 p-5">
            <SaleInfo
              data={{
                id: detailQuery.data.sale.invoiceNo,
                customer: detailQuery.data.sale.customerName,
                customerCode: detailQuery.data.info.customerCode,
                mobile: detailQuery.data.sale.customerPhone,
                date: detailQuery.data.sale.createdAt,
                reference: detailQuery.data.info.reference,
                location: detailQuery.data.info.location,
                payment: detailQuery.data.info.payment,
                status:
                  detailQuery.data.sale.status === "cancelled"
                    ? "Cancelled"
                    : Number(detailQuery.data.sale.due) > 0
                      ? "Due"
                      : "Completed",
              }}
            />
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Items
              </h3>
              {/* Product | Variant | Rate, as the client's mobile
                      document shows a sale: the Product ID under the name
                      and "× 2 Cylinder" under the rate. */}
              <div className="overflow-hidden rounded-xl border">
                <table className="w-full table-fixed text-xs">
                  <colgroup>
                    <col className="w-[48%]" />
                    <col className="w-[20%]" />
                    <col className="w-[32%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-left text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Product</th>
                      <th className="px-2 py-2 font-semibold">Variant</th>
                      <th className="px-3 py-2 text-right font-semibold">
                        Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {detailQuery.data.sale.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5 align-top">
                          <span className="block font-medium">
                            {item.productName}
                            {item.saleMode === "exchange" ? " - Exchange" : ""}
                          </span>
                          {item.productCode ? (
                            <span className="block tabular-nums text-slate-500">
                              {item.productCode}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-2 py-2.5 align-top text-slate-500">
                          {variantSize(item.variantLabel)}
                        </td>
                        <td className="px-3 py-2.5 text-right align-top tabular-nums">
                          <span className="block">
                            ৳
                            {Number(item.unitPrice).toLocaleString("en-US", {
                              maximumFractionDigits: 2,
                            })}
                          </span>
                          <span className="block whitespace-nowrap text-slate-500">
                            × {Number(item.quantity).toLocaleString("en-US")}{" "}
                            {capitalize(item.unitLabel)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="rounded-xl border p-4 text-sm">
              <DetailRow
                label="Subtotal"
                value={detailQuery.data.sale.subtotal}
              />
              <DetailRow
                label="Discount"
                value={detailQuery.data.sale.discount}
                negative
              />
              <DetailRow label="VAT" value={detailQuery.data.sale.tax} />
              <DetailRow
                label="Total"
                value={detailQuery.data.sale.total}
                strong
              />
              <DetailRow label="Paid" value={detailQuery.data.sale.paid} />
              <DetailRow
                label="Outstanding"
                value={detailQuery.data.sale.due}
                strong
              />
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Payment history
              </h3>
              <div className="space-y-2">
                {detailQuery.data.sale.payments.length === 0 ? (
                  <p className="rounded-xl border border-dashed p-4 text-sm text-slate-500">
                    No payment recorded yet.
                  </p>
                ) : (
                  detailQuery.data.sale.payments.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between rounded-xl border p-3 text-sm"
                    >
                      <div>
                        <div className="font-medium capitalize">
                          {entry.entryType} · {entry.paymentMethod}
                        </div>
                        <div className="text-xs text-slate-500">
                          {new Date(entry.paidAt).toLocaleString("en-BD")}
                          {entry.transactionRef
                            ? ` · ${entry.transactionRef}`
                            : ""}
                        </div>
                      </div>
                      <div
                        className={cn(
                          "font-semibold",
                          entry.entryType === "reversal" && "text-red-700",
                        )}
                      >
                        {entry.entryType === "reversal" ? "−" : ""} BDT{" "}
                        {money(entry.amount)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            {detailQuery.data.sale.voidReason && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <b>Void reason:</b> {detailQuery.data.sale.voidReason}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setInvoiceOpen(true)}>
                <Printer className="mr-2 h-4 w-4" /> Print / PDF
              </Button>
              {Number(detailQuery.data.sale.due) > 0 &&
                detailQuery.data.sale.status !== "cancelled" && (
                  <Button
                    className="bg-emerald-700 hover:bg-emerald-800"
                    onClick={() => {
                      collectRequestId.current = null;
                      setCollectForm((current) => ({
                        ...current,
                        amount: detailQuery.data!.sale.due,
                      }));
                      setCollectOpen(true);
                    }}
                  >
                    <Banknote className="mr-2 h-4 w-4" /> Collect Due
                  </Button>
                )}
              {detailQuery.data.sale.status !== "cancelled" && (
                <Button variant="destructive" onClick={() => setVoidOpen(true)}>
                  <Undo2 className="mr-2 h-4 w-4" /> Void sale
                </Button>
              )}
            </div>
          </div>
        )
      )}
    </>
  );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Sales</h1>
        <Button asChild variant="outline" className="h-9 gap-2">
          <Link href="/dashboard/pos">
            <ShoppingCart className="size-4" />
            POS Sale
          </Link>
        </Button>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by invoice, customer or phone"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setDateRange("all");
          setSource("all");
          setStatus("all");
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={dateRange}
          options={DATE_RANGES}
          onValueChange={filterChange(setDateRange)}
        />
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUSES}
          onValueChange={filterChange((v) => setStatus(v as SaleStatus))}
        />
        <FilterSelect
          compact={isMobile}
          label="Type"
          value={source}
          options={SOURCES}
          onValueChange={filterChange((v) => setSource(v as SaleSource))}
        />
      </CatalogFilterPanel>

      <section
        aria-label="Sales list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table
          className={
            isMobile
              ? "table-fixed text-xs [&_td]:px-1.5 [&_th]:px-1.5"
              : undefined
          }
        >
          {isMobile ? (
            <colgroup>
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
            {salesQuery.isLoading ? (
              Array.from({ length: 6 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : salesQuery.isError ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-24 text-center text-muted-foreground"
                >
                  Sales could not be loaded.{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline"
                    onClick={() => salesQuery.refetch()}
                  >
                    Try again
                  </button>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No sales match these filters."
                    : "POS sales and delivered online orders will appear here."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.key}
                  className="cursor-pointer"
                  onClick={() => openRow(row)}
                >
                  <TableCell
                    className={cn("tabular-nums", isMobile && "truncate")}
                    title={row.invoiceNo}
                  >
                    {isMobile
                      ? row.invoiceNo.replace(/^INV-/, "")
                      : row.invoiceNo}
                  </TableCell>
                  <TableCell className="truncate" title={row.customerName}>
                    {row.customerName}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.itemCount}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {/* An amber total = money still due. */}
                    <span
                      className={cn(
                        "font-medium",
                        row.due > 0 && "text-amber-700",
                      )}
                      title={row.due > 0 ? `৳ ${money(row.due)} due` : undefined}
                    >
                      {isMobile
                        ? row.total.toLocaleString("en-IN", {
                            maximumFractionDigits: 0,
                          })
                        : `৳ ${row.total.toLocaleString("en-IN")}`}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <button
                      type="button"
                      aria-label={`View ${row.invoiceNo}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        openRow(row);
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
              ))
            )}
          </TableBody>
        </Table>

        {totalCount > 0 ? (
          <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              {(page - 1) * PAGE_SIZE + 1}-
              {Math.min(page * PAGE_SIZE, totalCount)} of {totalCount}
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
                  onClick={() => setPage((value) => value - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-7"
                  disabled={page >= totalPages}
                  onClick={() => setPage((value) => value + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" />
                </Button>
              </nav>
            ) : null}
          </footer>
        ) : null}
      </section>

      {/* View only: full screen on phone, a compact modal on desktop. */}
      {isMobile ? (
        <Sheet
          open={selectedSaleId !== null}
          onOpenChange={(open) => !open && setSelectedSaleId(null)}
        >
          <SheetContent className="w-full overflow-y-auto data-[side=right]:w-full sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>Counter Sale</SheetTitle>
              <SheetDescription>
                {detailQuery.data?.sale.invoiceNo}
              </SheetDescription>
            </SheetHeader>
            {saleDetailBody}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog
          open={selectedSaleId !== null}
          onOpenChange={(open) => !open && setSelectedSaleId(null)}
        >
          <DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
            <DialogHeader className="shrink-0 border-b px-5 py-4">
              <DialogTitle>Counter Sale</DialogTitle>
              <DialogDescription>
                {detailQuery.data?.sale.invoiceNo}
              </DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {saleDetailBody}
            </div>
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={collectOpen} onOpenChange={setCollectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Collect Outstanding Balance</DialogTitle>
            <DialogDescription>
              Record one payment against this Counter Sale.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Amount</Label>
              <Input
                className="mt-1"
                type="number"
                min="0.01"
                step="0.01"
                value={collectForm.amount}
                onChange={(event) =>
                  setCollectForm({ ...collectForm, amount: event.target.value })
                }
              />
            </div>
            <div>
              <Label>Payment method</Label>
              <Select
                value={collectForm.paymentMethod}
                onValueChange={(value: typeof collectForm.paymentMethod) =>
                  setCollectForm({ ...collectForm, paymentMethod: value })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="online">Online Payment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Transaction reference</Label>
              <Input
                className="mt-1"
                value={collectForm.transactionRef}
                onChange={(event) =>
                  setCollectForm({
                    ...collectForm,
                    transactionRef: event.target.value,
                  })
                }
                placeholder="Optional"
              />
            </div>
            <div>
              <Label>Note</Label>
              <Input
                className="mt-1"
                value={collectForm.note}
                onChange={(event) =>
                  setCollectForm({ ...collectForm, note: event.target.value })
                }
                placeholder="Optional"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                Number(collectForm.amount) <= 0 || collectMutation.isPending
              }
              onClick={() => collectMutation.mutate()}
            >
              Record payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void this Counter Sale?</DialogTitle>
            <DialogDescription>
              This restores all sold stock and records compensating payment
              reversals. It cannot be partially applied.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label>Reason</Label>
            <Input
              className="mt-1"
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="Describe why the sale is being voided"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              Keep sale
            </Button>
            <Button
              variant="destructive"
              disabled={voidReason.trim().length < 5 || voidMutation.isPending}
              onClick={() => voidMutation.mutate()}
            >
              Void and restore stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <InvoicePreviewDialog
        invoiceId={onlineInvoiceId}
        posSaleId={invoiceOpen ? selectedSaleId : null}
        onClose={() => {
          setInvoiceOpen(false);
          setOnlineInvoiceId(null);
        }}
      />
    </div>
  );
}

function DetailRow({
  label,
  value,
  negative,
  strong,
}: {
  label: string;
  value: string | number | null;
  negative?: boolean;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex justify-between py-1",
        strong && "mt-2 border-t pt-3 font-semibold",
      )}
    >
      <span className="text-slate-500">{label}</span>
      <span>
        {negative && Number(value) > 0 ? "− " : ""}BDT {money(value)}
      </span>
    </div>
  );
}
