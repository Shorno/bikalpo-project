"use client";

import { useQuery } from "@tanstack/react-query";
import {
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { AlertCircle, Inbox, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ListFooter } from "@/components/features/lists/list-footer";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Badge } from "@/components/ui/badge";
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
import {
  type DispatchOrderRow,
  type DispatchStatus,
  getDispatchColumns,
} from "./_components/dispatch-columns";
import { getInvoiceStatusLabel } from "./_components/dispatch-utils";

type StatusFilter = "all" | DispatchStatus;
type DateFilter = "today" | "this_month" | "all";
type InvoiceFilter = "all" | "not_invoiced" | "partial" | "full";

const PER_PAGE = 30;

const statusConfig: { key: StatusFilter; label: string; emoji: string }[] = [
  { key: "all", label: "All", emoji: "📦" },
  { key: "ready_for_dispatch", label: "Ready", emoji: "🟣" },
  { key: "partially_invoiced", label: "Partial", emoji: "🟡" },
  { key: "invoiced", label: "Invoiced", emoji: "🟢" },
];

const dateOptions = [
  { id: "today", name: "Today" },
  { id: "this_month", name: "This month" },
];

const invoiceFilterOptions = [
  { id: "not_invoiced", name: "Not Invoiced" },
  { id: "partial", name: "Partial" },
  { id: "full", name: "Full" },
];

function getOrderDate(order: DispatchOrderRow) {
  return new Date(order.readyAt ?? order.createdAt);
}

function matchesDateFilter(order: DispatchOrderRow, dateRange: DateFilter) {
  if (dateRange === "all") return true;
  const date = getOrderDate(order);
  const now = new Date();
  if (dateRange === "today") {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    );
  }
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
}

function matchesSearch(order: DispatchOrderRow, search: string) {
  if (!search.trim()) return true;
  const query = search.trim().toLowerCase();
  const customer =
    order.customer.warehouseName ||
    order.customer.shopName ||
    order.customer.name ||
    order.shipping.name;
  return (
    order.orderNumber.toLowerCase().includes(query) ||
    customer.toLowerCase().includes(query) ||
    (order.customer.phoneNumber ?? "").toLowerCase().includes(query) ||
    order.shipping.phone.toLowerCase().includes(query)
  );
}

function matchesInvoiceFilter(order: DispatchOrderRow, filter: InvoiceFilter) {
  if (filter === "all") return true;
  const label = getInvoiceStatusLabel(order);
  if (filter === "not_invoiced") return label === "—";
  if (filter === "partial") return label === "Partial";
  if (filter === "full") return label === "Full";
  return true;
}

/**
 * Invoicing, formerly Dispatch Orders (client 2026-12-14): accepted orders
 * waiting to be invoiced, partly invoiced, or fully invoiced. No KPI cards;
 * the filters and tabs stay. Columns: Order ID, Customer (location under it
 * on desktop), Items (still to invoice of accepted), Amount.
 * Opens on All, and an order whose invoices are all delivered (or that was
 * cancelled after invoicing) stays on the list, faded (client 2026-12-18).
 */
export default function InvoicingPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dateRange, setDateRange] = useState<DateFilter>("all");
  const [invoiceFilter, setInvoiceFilter] = useState<InvoiceFilter>("all");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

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

  const selectStatus = (nextStatus: StatusFilter) => {
    setStatus(nextStatus);
    setPage(1);
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: ["warehouse", "dispatch-dashboard"],
    queryFn: () => orpc.warehouse.getDispatchDashboard.call({}),
  });

  const allOrders = useMemo((): DispatchOrderRow[] => {
    if (!data) return [];
    return [
      ...(data.readyOrders ?? []),
      ...(data.partiallyInvoicedOrders ?? []),
      ...(data.invoicedOrders ?? []),
    ].map((order) => ({
      ...order,
      status: order.status as DispatchStatus,
      invoices: (order.invoices ?? []).map((inv) => ({
        ...inv,
        fulfillmentMode: inv.fulfillmentMode ?? null,
        completionOtpVerifiedAt: inv.completionOtpVerifiedAt ?? null,
        needsFulfillmentConfig: inv.needsFulfillmentConfig ?? false,
      })),
    })) as unknown as DispatchOrderRow[];
  }, [data]);

  const counts: Record<StatusFilter, number> = useMemo(
    () => ({
      all: allOrders.length,
      ready_for_dispatch: data?.readyOrders?.length ?? 0,
      partially_invoiced: data?.partiallyInvoicedOrders?.length ?? 0,
      invoiced: data?.invoicedOrders?.length ?? 0,
    }),
    [allOrders.length, data],
  );

  const filteredOrders = useMemo(() => {
    return allOrders.filter((order) => {
      if (status !== "all" && order.status !== status) return false;
      if (!matchesSearch(order, debouncedSearch)) return false;
      if (!matchesDateFilter(order, dateRange)) return false;
      if (!matchesInvoiceFilter(order, invoiceFilter)) return false;
      return true;
    });
  }, [allOrders, status, debouncedSearch, dateRange, invoiceFilter]);

  const totalCount = filteredOrders.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PER_PAGE));
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PER_PAGE;
    return filteredOrders.slice(start, start + PER_PAGE);
  }, [filteredOrders, page]);

  const columns = useMemo(() => getDispatchColumns(isMobile), [isMobile]);

  const table = useReactTable({
    data: paginatedOrders,
    columns,
    state: { sorting, columnFilters },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    manualPagination: true,
    pageCount: totalPages,
  });

  const hasFilters =
    Boolean(search) || dateRange !== "all" || invoiceFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Invoicing</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/warehouse/dashboard/order-management"
            className="inline-flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            <ShoppingCart className="h-4 w-4" />
            Order Management
          </Link>
        </div>
      </div>

      {/* The same filter box as every other list (client 2026-12-23). */}
      <CatalogFilterPanel
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Order ID / Customer / Phone"
        gridClassName="grid-cols-2"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setDateRange("all");
          setInvoiceFilter("all");
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={dateRange}
          options={dateOptions}
          onValueChange={(value) => {
            setDateRange(value as DateFilter);
            setPage(1);
          }}
        />
        <FilterSelect
          compact={isMobile}
          label="Invoice Status"
          value={invoiceFilter}
          options={invoiceFilterOptions}
          onValueChange={(value) => {
            setInvoiceFilter(value as InvoiceFilter);
            setPage(1);
          }}
        />
      </CatalogFilterPanel>

      <div className="overflow-hidden rounded-xl border bg-background shadow-sm">
        <div className="flex items-center gap-1 overflow-x-auto border-b px-2 py-2 sm:px-4">
          {statusConfig.map((tab) => {
            const active = status === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => selectStatus(tab.key)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                  active
                    ? "bg-foreground text-background shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span>{tab.emoji}</span>
                {tab.label}
                <Badge
                  variant={active ? "secondary" : "outline"}
                  className="h-5 min-w-5 justify-center px-1.5 text-[10px]"
                >
                  {counts[tab.key]}
                </Badge>
              </button>
            );
          })}
        </div>

        {isLoading ? (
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
        ) : isError ? (
          <div className="grid min-h-[320px] place-items-center text-center">
            <div>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
                <AlertCircle className="h-6 w-6 text-red-500" />
              </div>
              <h2 className="mt-3 font-semibold">Failed to load invoicing</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Try refreshing or adjusting your filters.
              </p>
            </div>
          </div>
        ) : paginatedOrders.length === 0 ? (
          <div className="grid min-h-[320px] place-items-center text-center">
            <div>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                <Inbox className="h-6 w-6 text-muted-foreground" />
              </div>
              <h2 className="mt-3 font-semibold">No orders found</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Orders will appear here as they move through approval and become
                ready for invoicing.
              </p>
            </div>
          </div>
        ) : (
          <Table className={isMobile ? "table-fixed text-xs" : undefined}>
            {isMobile ? (
              <colgroup>
                <col className="w-[41%]" />
                <col className="w-[24%]" />
                <col className="w-[15%]" />
                <col className="w-[20%]" />
              </colgroup>
            ) : null}
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow
                  key={headerGroup.id}
                  className="bg-muted/30 hover:bg-muted/30"
                >
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      className={cn(
                        "text-xs font-semibold uppercase",
                        isMobile
                          ? "px-1.5 text-[10px] first:pl-3 last:pr-3"
                          : "px-4 tracking-wider",
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  // A finished order stays, faded (client 2026-12-18).
                  className={cn(
                    "cursor-pointer",
                    row.original.finished && "opacity-45 hover:opacity-70",
                  )}
                  // The row opens the order's invoicing page (client 2026-12-14).
                  onClick={() =>
                    router.push(
                      `/warehouse/dashboard/invoicing/${row.original.id}`,
                    )
                  }
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={
                        isMobile
                          ? "px-1.5 py-2.5 first:pl-3 last:pr-3"
                          : "px-4 py-3"
                      }
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {!isLoading && !isError ? (
          <ListFooter
            page={page}
            total={totalCount}
            noun="order"
            onPageChange={setPage}
          />
        ) : null}
      </div>
    </div>
  );
}
