"use client";

import { ChevronLeft, ChevronRight, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { PurchaseOrderStatusBadge } from "@/components/features/purchases/purchase-order-status";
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
import { useDeliveryOrders } from "@/hooks/use-shop-owner-api";
import {
  DATE_RANGES,
  rangeStart,
  shortOrderId,
} from "@/lib/order-list-filters";
import { cn } from "@/lib/utils";
import {
  DELIVERY_STATUS_LABELS,
  type DeliveryStatus,
  deliveryModeLabel,
} from "./_components/delivery-labels";

const ALL = "all";
const PAGE_SIZE = 30;
const COLUMNS = 5;

const STATUSES = Object.entries(DELIVERY_STATUS_LABELS).map(([id, name]) => ({
  id,
  name,
}));
const DELIVERY_TYPES = [
  { id: "delivery", name: "Internal Delivery" },
  { id: "self_pickup", name: "Self Pickup" },
];

const amount = (value: number) => value.toLocaleString("en-IN");

/**
 * The retailer's Delivery page, the wholesaler's Invoicing list for a shop
 * (client 2026-12-23): Order ID · Customer · Delivery · Amount · Status. The
 * invoice is made on the order, so every row has one; opening the row delivers
 * it. The ones still to deliver come first and the finished ones stay, faded.
 */
export default function DeliveryPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [mode, setMode] = useState(ALL);
  const [range, setRange] = useState(ALL);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const query = useDeliveryOrders({
    status: status === ALL ? undefined : (status as DeliveryStatus),
    mode: mode === ALL ? undefined : (mode as "delivery" | "self_pickup"),
    since: rangeStart(range)?.toISOString(),
    search: debouncedSearch || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const deliveries = query.data?.deliveries ?? [];
  const pagination = query.data?.pagination;
  const hasFilters =
    Boolean(search) || status !== ALL || mode !== ALL || range !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const cellPad = isMobile ? "px-1 first:pl-2 last:pr-2" : undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight">Delivery</h1>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/incoming-orders">
            <ShoppingCart className="size-4" />
            Orders
          </Link>
        </Button>
      </div>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by order ID, invoice, customer or delivery man"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setMode(ALL);
          setRange(ALL);
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUSES}
          onValueChange={filterChange(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Delivery Type"
          value={mode}
          options={DELIVERY_TYPES}
          onValueChange={filterChange(setMode)}
        />
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={range}
          options={DATE_RANGES}
          onValueChange={filterChange(setRange)}
        />
      </CatalogFilterPanel>

      <section
        aria-label="Delivery list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[22%]" />
              <col className="w-[17%]" />
              <col className="w-[16.5%]" />
              <col className="w-[14.5%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className={cellPad}>Order ID</TableHead>
              <TableHead className={cellPad}>Customer</TableHead>
              <TableHead className={cellPad}>Delivery</TableHead>
              <TableHead className={cn("text-right", cellPad)}>
                Amount
              </TableHead>
              <TableHead className={cn(isMobile && "text-right", cellPad)}>
                Status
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
                  Deliveries could not be loaded.{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline"
                    onClick={() => query.refetch()}
                  >
                    Try again
                  </button>
                </TableCell>
              </TableRow>
            ) : deliveries.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={COLUMNS}
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No deliveries match these filters."
                    : "Nothing to deliver yet. An order comes here once you generate its invoice."}
                </TableCell>
              </TableRow>
            ) : (
              deliveries.map((delivery) => {
                const href = `/dashboard/delivery/${delivery.orderId}`;
                return (
                  <TableRow
                    key={delivery.orderId}
                    className={cn(
                      "cursor-pointer",
                      delivery.finished && "opacity-45 hover:opacity-70",
                    )}
                    onClick={() => router.push(href)}
                  >
                    <TableCell
                      className={cn("whitespace-nowrap tabular-nums", cellPad)}
                    >
                      <Link
                        href={href}
                        title={delivery.orderNumber}
                        onClick={(event) => event.stopPropagation()}
                        className={cn(
                          "font-medium hover:underline",
                          isMobile && "block truncate",
                        )}
                      >
                        {isMobile
                          ? shortOrderId(delivery.orderNumber)
                          : delivery.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell className={cn("font-medium", cellPad)}>
                      <p
                        className={
                          isMobile
                            ? "line-clamp-2 whitespace-normal break-words"
                            : "max-w-56 truncate"
                        }
                        title={delivery.customerName}
                      >
                        {delivery.customerName}
                      </p>
                    </TableCell>
                    <TableCell className={cn("whitespace-normal", cellPad)}>
                      {deliveryModeLabel(delivery.fulfillmentMode)}
                      {delivery.deliverymanName ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {delivery.deliverymanName}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-nowrap text-right font-medium tabular-nums",
                        cellPad,
                      )}
                    >
                      {isMobile
                        ? amount(delivery.amount)
                        : `৳ ${amount(delivery.amount)}`}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "whitespace-normal",
                        delivery.status === "failed" && "text-red-700",
                        isMobile && "text-right",
                        cellPad,
                      )}
                    >
                      {/* A phone shows the icon only (user 2026-12-23). */}
                      {isMobile ? (
                        <PurchaseOrderStatusBadge
                          status={delivery.status}
                          iconOnly
                        />
                      ) : (
                        DELIVERY_STATUS_LABELS[delivery.status]
                      )}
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
