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
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Button } from "@/components/ui/button";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart";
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
import type { PurchaseOrderSource } from "./purchase-order-sources";
import { PurchaseOrderStatusBadge } from "./purchase-order-status";
import {
  PURCHASE_ORDER_STATUSES,
  type PurchaseOrderStatus,
} from "./purchase-order-types";

const ALL = "all";
const PAGE_SIZE = 20;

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
 * search and filters, Overview, Quick Actions, Last
 * Order Status, then the PO list (PO ID, Name, Item, Amount, Status).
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

      <PerformanceOverview source={source} />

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

      <LastOrderStatus source={source} />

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
              <TableHead className={isMobile ? "text-center" : undefined}>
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
                  <TableCell className="font-mono tabular-nums">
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
                  <TableCell className="text-right font-mono tabular-nums">
                    {order.items}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {isMobile
                      ? order.amount.toLocaleString("en-IN")
                      : money(order.amount)}
                  </TableCell>
                  <TableCell className={isMobile ? "text-center" : undefined}>
                    <PurchaseOrderStatusBadge
                      status={order.stage}
                      edited={order.edited}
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

function LastOrderStatus({ source }: { source: PurchaseOrderSource }) {
  const { data, isLoading } = source.useOverview("month");
  const last = data?.lastOrder;
  const currentIndex = last
    ? PURCHASE_ORDER_STATUSES.findIndex((step) => step.value === last.stage)
    : -1;

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-zinc-50/70 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Last Order Status
        </h2>
        {last ? (
          <Link
            href={`${source.detailBase}/${last.id}`}
            className="font-mono text-xs tabular-nums hover:underline"
          >
            <span className="font-semibold">{money(last.amount)}</span>
            <span className="text-muted-foreground"> · {last.poId}</span>
          </Link>
        ) : null}
      </header>
      <div className="px-4 py-3">
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : last ? (
          <OrderFlowStepper
            variant="inline"
            steps={PURCHASE_ORDER_STATUSES.map((item, index) => ({
              key: item.value,
              label: item.label,
              // Delivered is done; otherwise the current step is highlighted.
              completed:
                index < currentIndex ||
                (last.stage === "delivered" && index === currentIndex),
              date: null,
            }))}
          />
        ) : (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        )}
      </div>
    </section>
  );
}

const chartConfig = {
  value: { label: "Purchase value", color: "var(--chart-1)" },
} satisfies ChartConfig;

function PerformanceOverview({ source }: { source: PurchaseOrderSource }) {
  // Yearly (the last 12 months) by default (client 2026-12-08).
  const [period, setPeriod] = useState<"month" | "year">("year");
  const { data, isLoading, isError } = source.useOverview(period);
  const kpi = data?.kpi;
  const trend = data?.trend ?? [];
  const change = kpi?.dueChangePercent;

  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-zinc-50/70 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Overview
        </h2>
        <div
          role="group"
          aria-label="Period"
          className="inline-flex rounded-md border bg-background p-0.5"
        >
          {(
            [
              ["month", "Monthly"],
              ["year", "Yearly"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium",
                period === value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {isError ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          The overview could not be loaded.
        </p>
      ) : isLoading || !kpi ? (
        <div className="space-y-3 p-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-4 pt-4 sm:grid-cols-3">
            <Metric
              label="Total Purchase Value"
              value={money(kpi.totalPurchaseValue)}
              strong
            />
            <Metric
              label="Due"
              value={
                <>
                  {money(kpi.due)}{" "}
                  {change != null && change !== 0 ? (
                    <span
                      className={cn(
                        "text-xs font-medium",
                        change > 0 ? "text-red-600" : "text-emerald-700",
                      )}
                      title={
                        period === "year"
                          ? "Compared with the 12 months before"
                          : "Compared with last month"
                      }
                    >
                      {change > 0 ? "▲" : "▼"} {Math.abs(change)}%
                    </span>
                  ) : null}
                </>
              }
              strong
            />
            <Metric label="Purchase Orders" value={kpi.purchaseOrders} />
            <Metric label="Pending Orders" value={kpi.pendingOrders} />
            <Metric label="Advance" value={money(kpi.advance)} />
          </dl>

          <div className="px-2 pb-3 pt-4 sm:px-4">
            <p className="px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-0">
              Performance Trend (Purchase Value)
            </p>
            <ChartContainer
              config={chartConfig}
              className="mt-2 aspect-auto h-44 w-full"
            >
              <AreaChart
                data={trend}
                margin={{ left: 0, right: 8, top: 8, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={16}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  width={44}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(value: number) =>
                    value >= 1000
                      ? `${Number((value / 1000).toFixed(1))}k`
                      : `${value}`
                  }
                />
                <ChartTooltip
                  cursor={{ stroke: "var(--foreground)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const point = active ? payload?.[0]?.payload : null;
                    if (!point) return null;
                    return (
                      <div className="rounded-md border bg-background px-2.5 py-1.5 font-mono text-xs tabular-nums">
                        <p className="font-sans font-medium">{point.date}</p>
                        <p>Total {money(point.value)}</p>
                        <p className="text-amber-700">
                          Pending {money(point.pending)} · {point.pendingOrders}{" "}
                          {point.pendingOrders === 1 ? "order" : "orders"}
                        </p>
                      </div>
                    );
                  }}
                />
                <Area
                  dataKey="value"
                  type="monotone"
                  stroke="var(--color-value)"
                  fill="var(--color-value)"
                  fillOpacity={0.12}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartContainer>
          </div>
        </>
      )}
    </section>
  );
}

function Metric({
  label,
  value,
  strong,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd
        className={cn(
          "mt-0.5 font-mono tabular-nums",
          strong ? "text-lg font-semibold" : "text-sm font-medium",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
