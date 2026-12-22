"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  RefreshCwIcon,
  UserRoundIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import {
  DaybookCloseDay,
  signedTaka,
} from "@/components/dashboard/daybook/daybook-close-day";
import {
  clockTime,
  type DashboardPortal,
  portalBasePath,
  taka,
  useNotifications,
} from "@/components/dashboard/daybook/daybook-notifications";
import { DaybookQuickEntry } from "@/components/dashboard/daybook/daybook-quick-entry";
import { DaybookStockAlert } from "@/components/dashboard/daybook/daybook-stock-alert";
import { NotificationList } from "@/components/dashboard/daybook/notification-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/** Rows a list shows before "Show all". */
const SHORT_LIST = 5;

function greeting(now: Date) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Dhaka",
    }).format(now),
  );
  if (hour >= 5 && hour < 12) return "Good Morning";
  if (hour >= 12 && hour < 17) return "Good Afternoon";
  return "Good Evening";
}

const longDate = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(new Date(`${date}T00:00:00Z`));

/**
 * The Daybook in the client's order (Daybook.pdf, 2026-12-22): business,
 * Quick Entry, the four figures, Notification, Transaction, Stock Alert,
 * Validation Check, Day, Cash Check and Close Day. Every figure is today's
 * real one.
 */
export function DaybookKpiPage({ variant }: { variant: DashboardPortal }) {
  const base = portalBasePath(variant);
  const isWarehouse = variant === "warehouse";
  const queryClient = useQueryClient();
  const today = useQuery(
    orpc.daybook.getToday.queryOptions({ refetchInterval: 60_000, retry: 1 }),
  );
  const notifications = useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const data = today.data;

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.daybook.key() }),
      queryClient.invalidateQueries({
        queryKey: orpc.shopOwner.getLowStockProducts.key(),
      }),
      queryClient.invalidateQueries({
        queryKey: orpc.shopOwner.getExpiryStock.key(),
      }),
      queryClient.invalidateQueries({
        queryKey: orpc.stockOverview.getLowStockProducts.key(),
      }),
      queryClient.invalidateQueries({
        queryKey: orpc.warehouse.getExpiryStock.key(),
      }),
    ]);
    setRefreshing(false);
  };

  const ordersPath = `${base}/${isWarehouse ? "order-management" : "incoming-orders"}`;
  const position = data?.financialPosition;
  const figures = [
    {
      href: ordersPath,
      label: "Order",
      note: data && `${taka(data.orders.amount)} today`,
      value: data?.orders.count.toLocaleString("en-BD"),
    },
    {
      href: `${base}/finance`,
      label: "Financial Position",
      value: position && taka(position.total),
    },
    {
      href: `${base}/sales`,
      label: "Sales",
      note: data && `Yesterday ${taka(data.yesterday.sales)}`,
      value: data && taka(data.sales),
    },
    {
      href: `${base}/${isWarehouse ? "purchases" : "orders"}`,
      label: "Purchase",
      note: data && `Yesterday ${taka(data.yesterday.purchases)}`,
      value: data && taka(data.purchases),
    },
  ];
  const checks = [
    {
      href: ordersPath,
      label: "Orders to accept",
      total: data?.checks.pendingOrders,
    },
    {
      href: ordersPath,
      label: "Failed deliveries",
      total: data?.checks.failedDeliveries,
    },
    {
      href: ordersPath,
      label: "Payments to confirm",
      total: data?.checks.paymentsToConfirm,
    },
    {
      href: `${base}/sales-returns`,
      label: "Returns to accept",
      total: data?.checks.returnsToAccept,
    },
  ];
  const waiting = checks.reduce((total, row) => total + (row.total ?? 0), 0);
  const day = [
    { bar: "bg-primary", label: "Sales", value: data?.sales },
    {
      bar: "bg-emerald-700",
      label: "Collection",
      value: data?.day.collection,
    },
    { bar: "bg-amber-600", label: "Open Bill", value: data?.day.openBill },
    { bar: "bg-foreground", label: "Expense", value: data?.day.expense },
  ];
  const dayPeak = Math.max(...day.map((row) => row.value ?? 0), 1);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-7">
      <header>
        <div className="flex items-start justify-between gap-3">
          <h1
            className="text-balance font-semibold text-2xl leading-tight tracking-tight sm:text-3xl"
            suppressHydrationWarning
          >
            Daybook, {greeting(new Date())}
          </h1>
          <Button
            disabled={refreshing}
            onClick={() => void refresh()}
            size="sm"
            variant="outline"
          >
            <RefreshCwIcon className={cn(refreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate">
            {data ? (
              <>
                <span className="font-medium">{data.business.name}</span>
                <span className="text-muted-foreground">
                  {`, ${longDate(data.date)}`}
                </span>
              </>
            ) : (
              <Skeleton className="h-4 w-40" />
            )}
          </span>
          <span
            className="flex shrink-0 items-center gap-1 font-medium tabular-nums"
            title="Active staff"
          >
            {data?.business.staffCount ?? "–"}
            <UserRoundIcon className="size-4" />
            <span className="sr-only">active staff</span>
          </span>
        </div>
      </header>

      {today.isError && (
        <p className="rounded-lg border border-destructive/40 px-4 py-3 text-destructive text-sm">
          Could not load today's figures. Press Refresh to try again.
        </p>
      )}

      <section>
        <h2 className="mb-3 font-semibold text-lg">Quick Entry</h2>
        <DaybookQuickEntry onClosed={() => void refresh()} portal={variant} />
      </section>

      <section
        aria-label="Today"
        className="grid grid-cols-2 overflow-hidden rounded-lg border bg-card lg:grid-cols-[1fr_1.4fr_1fr_1fr]"
      >
        {figures.map((figure, index) => {
          const isPosition = index === 1;
          return (
            <Link
              className={cn(
                "flex min-w-0 flex-col p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
                isPosition
                  ? "bg-primary text-primary-foreground focus-visible:ring-white"
                  : "hover:bg-muted/50",
                index === 3 && "border-l",
                index > 1 && "border-t lg:border-t-0",
              )}
              href={figure.href}
              key={figure.label}
            >
              <span className="font-medium text-sm">{figure.label}</span>
              <span className="mt-1 block truncate font-semibold text-2xl tabular-nums lg:text-3xl">
                {figure.value ?? (
                  <Skeleton
                    className={cn("my-1 h-6 w-20", isPosition && "bg-white/25")}
                  />
                )}
              </span>
              {isPosition ? (
                position && <PositionSplit {...position} />
              ) : (
                <span className="mt-1 text-muted-foreground text-xs tabular-nums">
                  {figure.note ?? "\u00a0"}
                </span>
              )}
            </Link>
          );
        })}
      </section>

      <div className="grid items-start gap-7 lg:grid-cols-2 lg:gap-6">
        <ListSection
          empty={
            notifications.isPending
              ? "Loading…"
              : notifications.isError
                ? "Could not load notifications."
                : "Nothing new in the last 30 days."
          }
          items={notifications.data ?? []}
          render={(items) => (
            <NotificationList items={items} portal={variant} />
          )}
          title="Notification"
        />
        <ListSection
          empty={
            today.isPending
              ? "Loading…"
              : today.isError
                ? "Could not load transactions."
                : "No transaction today yet. Sales, payments and expenses show here as they are saved."
          }
          items={data?.transactions ?? []}
          render={(items) => (
            <ul className="divide-y">
              {items.map((item) => (
                <li
                  className="flex items-start gap-3 px-4 py-3 text-sm"
                  key={item.key}
                >
                  <FlowIcon flow={item.flow} />
                  <span className="min-w-0 flex-1">
                    <span className="block">{item.label}</span>
                    <span className="block truncate text-muted-foreground text-xs leading-5">
                      {[item.hasTime && clockTime(item.at), item.reference]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      item.flow === "in" && "text-emerald-700",
                      item.flow === "none" && "text-amber-700",
                    )}
                  >
                    {item.flow === "none"
                      ? taka(item.amount)
                      : signedTaka(
                          item.flow === "in" ? item.amount : -item.amount,
                        )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          title="Transaction"
        />
      </div>

      <Section title="Stock Alert">
        <DaybookStockAlert portal={variant} />
      </Section>

      <div className="grid items-start gap-7 lg:grid-cols-3 lg:gap-6">
        <Section
          aside={
            data && (
              <span
                className={cn(
                  "font-medium text-sm",
                  waiting > 0 ? "text-amber-700" : "text-emerald-700",
                )}
              >
                {waiting > 0 ? `${waiting} waiting` : "All clear"}
              </span>
            )
          }
          title="Validation Check"
        >
          <ul className="divide-y">
            {checks.map((check) => (
              <li key={check.label}>
                <Link
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50"
                  href={check.href}
                >
                  {check.total ? (
                    <CircleAlertIcon className="size-5 shrink-0 text-amber-700" />
                  ) : (
                    <CircleCheckIcon
                      className={cn(
                        "size-5 shrink-0",
                        data ? "text-emerald-700" : "text-muted-foreground",
                      )}
                    />
                  )}
                  <span className="flex-1">{check.label}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      check.total
                        ? "font-semibold text-amber-700"
                        : "text-muted-foreground",
                    )}
                  >
                    {check.total === undefined ? "–" : check.total || "None"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Day">
          <dl className="space-y-4 px-4 py-4">
            {day.map(({ bar, label, value }) => (
              <div key={label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <dt>{label}</dt>
                  <dd className="font-semibold tabular-nums">
                    {value === undefined ? "–" : taka(value)}
                  </dd>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={cn("h-full rounded-full", bar)}
                    style={{
                      width: `${Math.max(0, ((value ?? 0) / dayPeak) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="Cash Check">
          <DaybookCloseDay
            onClosed={() => void refresh()}
            systemCash={data?.systemCash}
            warnings={checks
              .filter((check) => check.total)
              .map((check) => `${check.total} ${check.label.toLowerCase()}`)}
          />
        </Section>
      </div>
    </div>
  );
}

/** Where the money is. A negative balance is listed but takes no width. */
function PositionSplit({
  bank,
  cash,
  online,
}: {
  bank: number;
  cash: number;
  online: number;
}) {
  const parts = [
    { bar: "bg-white", label: "Cash", value: cash },
    { bar: "bg-white/60", label: "Bank", value: bank },
    { bar: "bg-white/35", label: "Online", value: online },
  ].filter((part) => part.value !== 0);
  if (parts.length === 0) return null;
  return (
    <span className="mt-2 block">
      <span
        aria-hidden="true"
        className="flex h-1.5 gap-0.5 overflow-hidden rounded-full"
      >
        {parts.map((part) => (
          <span
            className={part.bar}
            key={part.label}
            style={{ flex: `${Math.max(part.value, 0)} 1 0%` }}
          />
        ))}
      </span>
      <span className="mt-2 flex flex-col gap-x-3 gap-y-0.5 whitespace-nowrap text-xs tabular-nums lg:flex-row lg:flex-wrap">
        {parts.map((part) => (
          <span className="flex items-center gap-1.5" key={part.label}>
            <span className={cn("size-2 shrink-0 rounded-full", part.bar)} />
            {part.label} {taka(part.value)}
          </span>
        ))}
      </span>
    </span>
  );
}

/** Green arrow in, black arrow out, amber clock for a bill not paid yet. */
function FlowIcon({ flow }: { flow: "in" | "none" | "out" }) {
  if (flow === "in") {
    return (
      <ArrowDownLeftIcon className="mt-0.5 size-4 shrink-0 text-emerald-700" />
    );
  }
  if (flow === "out") {
    return <ArrowUpRightIcon className="mt-0.5 size-4 shrink-0" />;
  }
  return <ClockIcon className="mt-0.5 size-4 shrink-0 text-amber-700" />;
}

function Section({
  aside,
  children,
  title,
}: {
  aside?: ReactNode;
  children: ReactNode;
  title: string;
}) {
  return (
    <section className="min-w-0">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold text-lg">{title}</h2>
        {aside}
      </div>
      <div className="overflow-hidden rounded-lg border bg-card">
        {children}
      </div>
    </section>
  );
}

function ListSection<T>({
  empty,
  items,
  render,
  title,
}: {
  empty: string;
  items: T[];
  render: (items: T[]) => ReactNode;
  title: string;
}) {
  const [all, setAll] = useState(false);
  return (
    <Section
      aside={
        items.length > SHORT_LIST && (
          <button
            className="-my-2 py-2 font-medium text-primary text-sm hover:underline"
            onClick={() => setAll((value) => !value)}
            type="button"
          >
            {all ? "Show less" : `Show all ${items.length}`}
          </button>
        )
      }
      title={title}
    >
      {items.length === 0 ? (
        <p className="text-balance px-6 py-8 text-center text-muted-foreground text-sm">
          {empty}
        </p>
      ) : (
        render(all ? items : items.slice(0, SHORT_LIST))
      )}
    </Section>
  );
}
