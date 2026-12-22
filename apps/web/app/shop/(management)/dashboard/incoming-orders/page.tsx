"use client";

import { ChevronLeft, ChevronRight, Eye } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import {
  PURCHASE_ORDER_STATUSES,
  type PurchaseOrderStatus,
} from "@/components/features/purchases/purchase-order-types";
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
import { useIncomingOrders } from "@/hooks/use-shop-owner-api";
import { cn } from "@/lib/utils";

const ALL = "all";
const PAGE_SIZE = 30;
const COLUMNS = 5;

// The same Date Range options as Purchase Orders.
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

const amount = (value: unknown) => Number(value || 0).toLocaleString("en-IN");

/** The order number without its prefix, for the narrow phone column. */
const shortOrderId = (orderNumber: string) =>
  orderNumber.replace(/^[A-Z]+-/, "");

/**
 * The retailer's one Orders page (client 2026-12-23): Order ID · Customer ·
 * Items · Amount · View, with the Purchase Orders filters. The status is a
 * filter and shows on the order. View, or the row, opens the order, where it
 * is accepted, changed or rejected and its invoice is made.
 */
export default function IncomingOrdersPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [range, setRange] = useState(ALL);
  const [customer, setCustomer] = useState(ALL);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const query = useIncomingOrders({
    stage: status === ALL ? undefined : (status as PurchaseOrderStatus),
    search: debouncedSearch || undefined,
    since: rangeStart(range)?.toISOString(),
    customer: customer === ALL ? undefined : customer,
    page,
    limit: PAGE_SIZE,
  });
  const orders = query.data?.orders ?? [];
  const pagination = query.data?.pagination;
  const hasFilters =
    Boolean(search) || status !== ALL || range !== ALL || customer !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const cellPad = isMobile ? "px-1.5" : undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">Orders</h1>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by order ID, invoice, customer or product"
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
          options={PURCHASE_ORDER_STATUSES.map((item) => ({
            id: item.value,
            name: item.label,
          }))}
          onValueChange={filterChange(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Name"
          value={customer}
          options={(query.data?.customers ?? []).map((item) => ({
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
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[31%]" />
              <col className="w-[27%]" />
              <col className="w-[12%]" />
              <col className="w-[18%]" />
              <col className="w-[12%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className={cellPad}>Order ID</TableHead>
              <TableHead className={cellPad}>Customer</TableHead>
              <TableHead className={cn("text-right", cellPad)}>Items</TableHead>
              <TableHead className={cn("text-right", cellPad)}>
                Amount
              </TableHead>
              <TableHead className={cn("text-right", cellPad)}>
                {isMobile ? <span className="sr-only">Action</span> : "Action"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              Array.from({ length: 6 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={COLUMNS}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : query.isError ? (
              <TableRow>
                <TableCell
                  colSpan={COLUMNS}
                  className="h-24 text-center text-muted-foreground"
                >
                  Orders could not be loaded.{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline"
                    onClick={() => query.refetch()}
                  >
                    Try again
                  </button>
                </TableCell>
              </TableRow>
            ) : orders.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={COLUMNS}
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No orders match these filters."
                    : "No orders yet. Orders from your customers appear here."}
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => {
                const href = `/dashboard/incoming-orders/${order.id}`;
                const name = order.customerName || order.shippingName;
                return (
                  <TableRow
                    key={order.id}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell
                      className={cn("whitespace-nowrap tabular-nums", cellPad)}
                    >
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
                    <TableCell className={cn("font-medium", cellPad)}>
                      <p
                        className={isMobile ? "truncate" : "max-w-56 truncate"}
                        title={name}
                      >
                        {name}
                      </p>
                    </TableCell>
                    <TableCell
                      className={cn("text-right tabular-nums", cellPad)}
                    >
                      {order.items.length}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-nowrap text-right font-medium tabular-nums",
                        cellPad,
                      )}
                    >
                      {isMobile
                        ? amount(order.total)
                        : `৳ ${amount(order.total)}`}
                    </TableCell>
                    <TableCell className={cn("text-right", cellPad)}>
                      <Button
                        asChild
                        variant="outline"
                        size={isMobile ? "icon" : "sm"}
                        className={isMobile ? "size-7" : undefined}
                      >
                        <Link
                          href={href}
                          aria-label={`View ${order.orderNumber}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {isMobile ? <Eye className="size-3.5" /> : "View"}
                        </Link>
                      </Button>
                    </TableCell>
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
