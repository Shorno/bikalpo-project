"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  ORDER_TYPE_LABELS,
  type OrderRow,
  OrderStatusBadge,
} from "./_components/order-columns";

const ALL = "all";
// 30 rows a page, like Purchase Orders (client 2026-12-12).
const PAGE_SIZE = 30;

type Source = "all" | "direct" | "salesman" | "estimate" | "pre_order";
type StatusFilter =
  | "all"
  | "pending"
  | "approved"
  | "ready_for_dispatch"
  | "partially_invoiced"
  | "invoiced"
  | "processing"
  | "rejected";

/**
 * Order-type tabs. Salesman holds orders from customers with a salesman
 * assigned (client rule 2026-12-12); Estimate and Pre-Order stay off until
 * those flows exist.
 */
const sourceConfig: {
  key: Source;
  label: string;
  emoji: string;
  enabled: boolean;
}[] = [
  { key: "all", label: "All", emoji: "📦", enabled: true },
  { key: "direct", label: "Direct", emoji: "🔴", enabled: true },
  { key: "salesman", label: "Salesman", emoji: "🔵", enabled: true },
  { key: "estimate", label: "Estimate", emoji: "🟣", enabled: false },
  { key: "pre_order", label: "Pre-Order", emoji: "🟡", enabled: false },
];

const STATUSES = [
  { id: "pending", name: "Pending Approval" },
  { id: "approved", name: "Approved" },
  { id: "ready_for_dispatch", name: "Ready for Dispatch" },
  { id: "partially_invoiced", name: "Partially Invoiced" },
  { id: "invoiced", name: "Invoiced" },
  { id: "processing", name: "Processing" },
  { id: "rejected", name: "Rejected" },
];

// The same Date Range options as the Purchase Orders filter.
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

const money = (value: unknown) =>
  `৳ ${Number(value || 0).toLocaleString("en-IN")}`;

/** The order number without its prefix, for the narrow phone column. */
function shortOrderId(orderNumber: string) {
  return orderNumber.replace(/^[A-Z]+-/, "");
}

/**
 * The wholesaler's Orders list (client review 2026-12-12): the Purchase
 * Orders filter, the order-type tabs, 30 rows a page and the columns Order
 * ID, Customer, Type, Items, Amount, Status, Action. On a phone it follows the
 * retailer's Purchase Orders list.
 */
export default function WarehouseOrderManagementPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [source, setSource] = useState<Source>("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [range, setRange] = useState(ALL);
  const [customer, setCustomer] = useState(ALL);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const queryInput = {
    source,
    status: status as StatusFilter,
    since: rangeStart(range)?.toISOString(),
    customer: customer === ALL ? undefined : customer,
    search: debouncedSearch || undefined,
    page,
    limit: PAGE_SIZE,
  };
  const list = useQuery({
    queryKey: ["warehouse", "order-management", queryInput],
    queryFn: () => orpc.warehouse.getOrderOverview.call(queryInput),
  });

  const orders = (list.data?.orders ?? []) as OrderRow[];
  const pagination = list.data?.pagination;
  const summary = list.data?.summary ?? {
    direct: 0,
    salesman: 0,
    estimate: 0,
    preOrder: 0,
  };
  const counts: Record<Source, number> = {
    all:
      summary.direct + summary.salesman + summary.estimate + summary.preOrder,
    direct: summary.direct,
    salesman: summary.salesman,
    estimate: summary.estimate,
    pre_order: summary.preOrder,
  };
  const hasFilters =
    Boolean(search) || status !== ALL || range !== ALL || customer !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const detailHref = (id: number) =>
    `/warehouse/dashboard/order-management/${id}`;
  const columns = isMobile ? 5 : 7;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      {/* "Orders", no subtitle, no KPI cards (client 2026-12-12). */}
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Orders</h1>
        <Button asChild variant="outline" size="sm">
          <Link href="/warehouse/dashboard/dispatch-orders">
            <Truck className="size-4" />
            Dispatch Board
          </Link>
        </Button>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by order ID, customer or phone"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setRange(ALL);
          setCustomer(ALL);
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={range}
          options={DATE_RANGES}
          onValueChange={filterChange(setRange)}
        />
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUSES}
          onValueChange={filterChange(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Name"
          value={customer}
          options={(list.data?.customers ?? []).map((item) => ({
            id: item.value,
            name: item.label,
          }))}
          onValueChange={filterChange(setCustomer)}
        />
      </CatalogFilterPanel>

      <section
        aria-label="Order list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <div
          role="tablist"
          aria-label="Order type"
          className="flex items-center gap-1 overflow-x-auto border-b px-2 py-2 sm:px-3"
        >
          {sourceConfig.map((tab) => {
            const active = source === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={!tab.enabled}
                title={tab.enabled ? undefined : "Coming soon"}
                onClick={() => {
                  setSource(tab.key);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors max-md:text-xs",
                  active
                    ? "bg-foreground text-background shadow-sm"
                    : tab.enabled
                      ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                      : "cursor-not-allowed text-muted-foreground/40",
                )}
              >
                <span aria-hidden>{tab.emoji}</span>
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

        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[31%]" />
              <col className="w-[10%]" />
              <col className="w-[18%]" />
              <col className="w-[13%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>Order ID</TableHead>
              <TableHead>Customer</TableHead>
              {/* Below 1280px the type moves under the customer name. */}
              {isMobile ? null : (
                <TableHead className="max-xl:hidden">Type</TableHead>
              )}
              <TableHead className="text-right">
                {isMobile ? "Item" : "Items"}
              </TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead
                className={isMobile ? "text-center" : "pl-6 max-xl:pl-3"}
              >
                {isMobile ? <span className="sr-only">Status</span> : "Status"}
              </TableHead>
              {isMobile ? null : (
                <TableHead className="text-right">Action</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 6 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={columns}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-24 text-center text-muted-foreground"
                >
                  Orders could not be loaded.{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline"
                    onClick={() => list.refetch()}
                  >
                    Try again
                  </button>
                </TableCell>
              </TableRow>
            ) : orders.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {hasFilters || source !== "all"
                    ? "No orders match these filters."
                    : "No orders yet. Orders from your retailers appear here."}
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => {
                const href = detailHref(order.id);
                const type = ORDER_TYPE_LABELS[order.type] ?? "Direct";
                return (
                  <TableRow
                    key={order.id}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell className="whitespace-nowrap tabular-nums">
                      <Link
                        href={href}
                        title={order.orderNumber}
                        onClick={(event) => event.stopPropagation()}
                        className={cn(
                          "font-medium hover:underline",
                          isMobile && "block truncate",
                        )}
                      >
                        {isMobile
                          ? shortOrderId(order.orderNumber)
                          : order.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell className={cn(isMobile && "truncate")}>
                      <p
                        className={cn(
                          "font-medium",
                          isMobile ? "truncate" : "max-w-56 truncate",
                        )}
                        title={order.customerName}
                      >
                        {order.customerName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {isMobile ? (
                          type
                        ) : (
                          <>
                            <span className="max-xl:hidden">
                              {order.shippingPhone}
                            </span>
                            <span className="xl:hidden">{type}</span>
                          </>
                        )}
                      </p>
                    </TableCell>
                    {isMobile ? null : (
                      <TableCell className="text-muted-foreground max-xl:hidden">
                        {type}
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">
                      {order.itemCount}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-medium tabular-nums">
                      {isMobile
                        ? Number(order.total || 0).toLocaleString("en-IN")
                        : money(order.total)}
                    </TableCell>
                    <TableCell
                      className={isMobile ? "text-center" : "pl-6 max-xl:pl-3"}
                    >
                      <OrderStatusBadge order={order} iconOnly={isMobile} />
                    </TableCell>
                    {isMobile ? null : (
                      <TableCell className="text-right">
                        <Button
                          asChild
                          size="sm"
                          variant="ghost"
                          className="h-8 gap-1 px-2 text-primary"
                        >
                          <Link
                            href={href}
                            aria-label={`View order ${order.orderNumber}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            View
                            <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <p>
            {pagination?.totalCount ?? 0}{" "}
            {pagination?.totalCount === 1 ? "order" : "orders"}
          </p>
          {pagination && pagination.totalPages > 1 ? (
            <nav aria-label="Pages" className="flex items-center gap-2">
              <span className="tabular-nums">
                {pagination.page} / {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((current) => current + 1)}
                aria-label="Next page"
              >
                <ChevronRight className="size-4" />
              </Button>
            </nav>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
