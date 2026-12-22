"use client";

import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Plus,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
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
import {
  type OverviewPeriod,
  PerformanceOverview,
} from "./performance-overview";
import type { PurchaseOrderSource } from "./purchase-order-sources";
import { PurchaseOrderStatusBadge } from "./purchase-order-status";
import {
  PURCHASE_ORDER_STATUSES,
  type PurchaseOrderStatus,
} from "./purchase-order-types";

const ALL = "all";
// 30 rows a page (client 2026-12-09).
const PAGE_SIZE = 30;

const money = (value: number) => `৳ ${value.toLocaleString("en-IN")}`;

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

/** The order number without its prefix, for the narrow mobile column. */
function shortPoId(poId: string) {
  return poId.replace(/^[A-Z]+-/, "");
}

/**
 * The retailer's Purchase Orders page, per the client's document (2026-12):
 * search and filters, Overview, Quick Actions, then
 * the PO list (PO ID, Name, Item, Amount, Status). On a phone the Overview
 * hides while there is search text, so the results are in view (2026-12-22).
 */
export function PurchaseOrderListView({
  source,
}: {
  source: PurchaseOrderSource;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [supplier, setSupplier] = useState(ALL);
  const [range, setRange] = useState(ALL);
  const [page, setPage] = useState(1);
  // Yearly (the last 12 months) by default (client 2026-12-08).
  const [period, setPeriod] = useState<OverviewPeriod>("year");
  const debouncedSearch = useDebounce(search.trim(), 300);

  const list = source.useList({
    search: debouncedSearch,
    stage: status === ALL ? undefined : (status as PurchaseOrderStatus),
    supplier: supplier === ALL ? undefined : supplier,
    dateFrom: rangeStart(range)?.toISOString(),
    page,
    limit: PAGE_SIZE,
  });
  const orders = list.data?.orders ?? [];
  const pagination = list.data?.pagination;
  const hasFilters =
    Boolean(search) || status !== ALL || supplier !== ALL || range !== ALL;
  const detailHref = (id: number) => `${source.detailBase}/${id}`;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      {/* Title only: no description line (client 2026-12-08). */}
      <header>
        <h1 className="text-xl font-bold tracking-tight">{source.title}</h1>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by PO ID, invoice, supplier or product"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setSupplier(ALL);
          setRange(ALL);
          setPage(1);
        }}
      >
        {/* Date Range comes first (client 2026-12-08). */}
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
          value={supplier}
          options={(list.data?.suppliers ?? []).map((item) => ({
            id: item.value,
            name: item.label,
          }))}
          onValueChange={filterChange(setSupplier)}
        />
      </CatalogFilterPanel>

      {isMobile && search.trim() ? null : (
        <PurchaseOverview
          source={source}
          period={period}
          onPeriodChange={setPeriod}
        />
      )}

      <section
        aria-label="Quick actions"
        className="grid grid-cols-3 gap-2 sm:gap-3"
      >
        {/* One-word labels so the three buttons fit a phone (client 2026-12-08). */}
        <QuickAction href={source.createPurchaseHref} icon={<Plus />} primary>
          Purchase
        </QuickAction>
        <QuickAction href={source.paySupplierHref} icon={<CreditCard />}>
          Pay
        </QuickAction>
        <QuickAction href={source.addSupplierHref} icon={<UserPlus />}>
          Supplier
        </QuickAction>
      </section>

      <section
        aria-label="Purchase order list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[31%]" />
              <col className="w-[26%]" />
              <col className="w-[11%]" />
              <col className="w-[18%]" />
              <col className="w-[14%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>PO ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Item</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              {/* Status sits at the right edge (client 2026-12-17). */}
              <TableHead className={isMobile ? "text-center" : "text-right"}>
                {isMobile ? <span className="sr-only">Status</span> : "Status"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 5 }, (_, index) => (
                <TableRow key={index}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-24 text-center text-muted-foreground"
                >
                  Purchase orders could not be loaded.{" "}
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
                  colSpan={5}
                  className="h-24 text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No purchase orders match these filters."
                    : "No purchase orders yet. Use Create Purchase to order from a supplier."}
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => (
                <TableRow
                  key={order.id}
                  className="cursor-pointer"
                  onClick={() => router.push(detailHref(order.id))}
                >
                  <TableCell className="tabular-nums">
                    <Link
                      href={detailHref(order.id)}
                      title={order.poId}
                      className={cn(
                        "font-medium hover:underline",
                        isMobile && "block truncate",
                      )}
                    >
                      {isMobile ? shortPoId(order.poId) : order.poId}
                    </Link>
                  </TableCell>
                  <TableCell
                    className={cn("font-medium", isMobile && "truncate")}
                  >
                    {order.supplier}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {order.items}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {isMobile
                      ? order.amount.toLocaleString("en-IN")
                      : money(order.amount)}
                  </TableCell>
                  <TableCell
                    className={isMobile ? "text-center" : "text-right"}
                  >
                    <PurchaseOrderStatusBadge
                      status={order.stage}
                      edited={order.edited}
                      partial={order.partial}
                      iconOnly={isMobile}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <p>Click any order to view details and track it.</p>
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

function QuickAction({
  href,
  icon,
  primary,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      asChild
      variant={primary ? "default" : "outline"}
      className="h-auto min-h-11 whitespace-normal px-2 py-2 text-xs sm:text-sm [&_svg]:size-4"
    >
      <Link href={href}>
        {icon}
        {children}
      </Link>
    </Button>
  );
}

function PurchaseOverview({
  source,
  period,
  onPeriodChange,
}: {
  source: PurchaseOrderSource;
  period: OverviewPeriod;
  onPeriodChange: (period: OverviewPeriod) => void;
}) {
  const { data, isError } = source.useOverview(period);
  return (
    <PerformanceOverview
      subject="Purchase"
      data={
        data && {
          ...data.kpi,
          value: data.kpi.totalPurchaseValue,
          orders: data.kpi.purchaseOrders,
          trend: data.trend,
        }
      }
      isError={isError}
      period={period}
      onPeriodChange={onPeriodChange}
    />
  );
}
