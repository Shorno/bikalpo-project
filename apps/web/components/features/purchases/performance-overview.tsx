"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const chartConfig = {
  value: { label: "Value", color: "var(--chart-1)" },
} satisfies ChartConfig;

const money = (value: number) => `৳ ${value.toLocaleString("en-IN")}`;

export type OverviewPeriod = "month" | "year";

export type OverviewData = {
  value: number;
  due: number;
  dueChangePercent: number | null;
  orders: number;
  pendingOrders: number;
  advance: number;
  trend: Array<{
    date: string;
    value: number;
    pending: number;
    pendingOrders: number;
  }>;
};

/**
 * The Overview card of Purchase Orders and Sales, one card so the two read
 * the same (client 2026-12-23): the figures, Monthly or Yearly, and the
 * trend, whose tooltip shows what is still pending.
 */
export function PerformanceOverview({
  subject,
  data,
  isError,
  period,
  onPeriodChange,
}: {
  subject: "Purchase" | "Sales";
  data: OverviewData | undefined;
  isError: boolean;
  period: OverviewPeriod;
  onPeriodChange: (period: OverviewPeriod) => void;
}) {
  const change = data?.dueChangePercent;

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
              onClick={() => onPeriodChange(value)}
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
      ) : !data ? (
        <div className="space-y-3 p-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-4 pt-4 sm:grid-cols-3">
            <Metric
              label={`Total ${subject} Value`}
              value={money(data.value)}
              strong
            />
            <Metric
              label="Due"
              value={
                <>
                  {money(data.due)}{" "}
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
            <Metric label={`${subject} Orders`} value={data.orders} />
            <Metric label="Pending Orders" value={data.pendingOrders} />
            <Metric label="Advance" value={money(data.advance)} />
          </dl>

          <div className="px-2 pb-3 pt-4 sm:px-4">
            <p className="px-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:px-0">
              Performance Trend ({subject} Value)
            </p>
            <ChartContainer
              config={chartConfig}
              className="mt-2 aspect-auto h-44 w-full"
            >
              <AreaChart
                data={data.trend}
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
                      <div className="rounded-md border bg-background px-2.5 py-1.5 text-xs tabular-nums">
                        <p className="font-medium">{point.date}</p>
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
          "mt-0.5 tabular-nums",
          strong ? "text-lg font-semibold" : "text-sm font-medium",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
