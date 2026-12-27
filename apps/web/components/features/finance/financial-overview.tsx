"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
} from "@/components/ui/chart";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

/** Told apart by colour-blind readers too; the legend names each one. */
const chartConfig = {
  income: { label: "Income", color: "#059669" },
  expense: { label: "Expense", color: "#ea580c" },
  profit: { label: "Profit", color: "#2563eb" },
} satisfies ChartConfig;

const SERIES = ["income", "expense", "profit"] as const;

const money = (value: number) =>
  `${value < 0 ? "-" : ""}৳ ${Math.abs(value).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

/** 1500 → 1.5k, 250000 → 2.5L, 30000000 → 3Cr, for the narrow axis. */
function shortMoney(value: number) {
  const size = Math.abs(value);
  const [unit, suffix] =
    size >= 1e7
      ? [1e7, "Cr"]
      : size >= 1e5
        ? [1e5, "L"]
        : size >= 1e3
          ? [1e3, "k"]
          : [1, ""];
  return `${Number((value / unit).toFixed(1))}${suffix}`;
}

/** The ready-made dates (user 2026-12-24); Custom asks for two. */
export const PERIODS = [
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "last_6_months", label: "Last 6 Months" },
  { value: "last_12_months", label: "Last 1 Year" },
  { value: "this_year", label: "This Year" },
  { value: "custom", label: "Custom" },
] as const;

export type Period = (typeof PERIODS)[number]["value"];

const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

function coveredDates(startDate: string, endDate: string) {
  const show = (day: string) => format(parseISO(day), "d MMM yyyy");
  return startDate === endDate
    ? show(startDate)
    : `${show(startDate)} to ${show(endDate)}`;
}

/**
 * Finance > Financial Overview for the retailer and the wholesaler, as drawn
 * in the client's CONSUMER document (2026-12-24): one period, three totals
 * and the Cash Flow Trend. A phone shows only the three amounts, in the header
 * of the graph (user 2026-12-24).
 */
export function FinancialOverview() {
  const [period, setPeriod] = useState<Period>("today");
  const [custom, setCustom] = useState({ startDate: "", endDate: "" });
  const overview = useQuery({
    ...orpc.financialOverview.get.queryOptions({
      input: period === "custom" ? { period, ...custom } : { period },
    }),
    placeholderData: keepPreviousData,
  });
  const data = overview.data;
  const loss = data ? data.net.total < 0 : false;

  const changePeriod = (next: Period) => {
    if (next === "custom") {
      // Starts from the dates on screen, up to today.
      const today = dayKey(new Date());
      const end = data && data.endDate < today ? data.endDate : today;
      setCustom({ startDate: data?.startDate ?? today, endDate: end });
    }
    setPeriod(next);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start justify-between gap-3 sm:block">
          <div className="min-w-0">
            <h1 className="whitespace-nowrap text-lg font-bold min-[390px]:text-xl tracking-tight">
              Financial Overview
            </h1>
            {data ? (
              <p className="text-sm text-muted-foreground">
                {coveredDates(data.startDate, data.endDate)}
              </p>
            ) : (
              <Skeleton className="mt-1 h-4 w-28" />
            )}
          </div>
          <div className="sm:hidden">
            <PeriodSelect value={period} onChange={changePeriod} />
          </div>
        </div>
        <div
          className={cn(
            "flex items-center gap-2",
            period !== "custom" && "max-sm:hidden",
          )}
        >
          {period === "custom" ? (
            <div className="grid grid-cols-2 gap-2 max-sm:w-full">
              <DatePicker
                label="From"
                value={custom.startDate}
                onChange={(startDate) =>
                  startDate &&
                  setCustom((dates) => ({
                    startDate,
                    endDate:
                      dates.endDate < startDate ? startDate : dates.endDate,
                  }))
                }
                displayFormat="d MMM yyyy"
                fromYear={2020}
                disableFuture
                closeOnSelect
                className="sm:w-36"
              />
              <DatePicker
                label="To"
                value={custom.endDate}
                onChange={(endDate) =>
                  endDate &&
                  setCustom((dates) => ({
                    startDate:
                      dates.startDate > endDate ? endDate : dates.startDate,
                    endDate,
                  }))
                }
                displayFormat="d MMM yyyy"
                fromYear={2020}
                disableFuture
                closeOnSelect
                className="sm:w-36"
              />
            </div>
          ) : null}
          <div className="max-sm:hidden">
            <PeriodSelect value={period} onChange={changePeriod} />
          </div>
        </div>
      </header>

      {overview.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              The overview could not be loaded.
            </p>
            <Button variant="outline" onClick={() => overview.refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Totals"
            className={cn(
              "grid grid-cols-3 gap-4 max-sm:hidden",
              overview.isPlaceholderData && "opacity-60",
            )}
          >
            <Total
              label="Total Income"
              color={chartConfig.income.color}
              value={data && money(data.income.total)}
            >
              {data ? (
                <Line label="Total invoice" value={data.income.invoices} />
              ) : null}
            </Total>
            <Total
              label="Total Expenses"
              color={chartConfig.expense.color}
              value={data && money(data.expense.total)}
            >
              {data ? (
                <>
                  <Line label="Total bill" value={data.expense.bills} />
                  <Line
                    label="Cost of goods sold"
                    value={money(data.expense.goods)}
                  />
                  <Line
                    label="Other expenses"
                    value={money(data.expense.other)}
                  />
                </>
              ) : null}
            </Total>
            <Total
              label="Net Balance"
              className={
                data
                  ? loss
                    ? "bg-red-700 text-white"
                    : "bg-primary text-primary-foreground"
                  : undefined
              }
              value={data && money(data.net.total)}
            >
              {data ? (
                <>
                  <Line
                    label={loss ? "Loss" : "Profit"}
                    value={
                      data.net.percent === null
                        ? "–"
                        : `${data.net.percent > 0 ? "+" : ""}${data.net.percent.toLocaleString("en-IN", { minimumFractionDigits: 2 })}%`
                    }
                  />
                  <p className="text-xs opacity-90">Income minus expenses</p>
                </>
              ) : null}
            </Total>
          </section>

          <CashFlowTrend
            points={data?.trend}
            totals={
              data && {
                income: data.income.total,
                expense: data.expense.total,
                profit: data.net.total,
              }
            }
            faded={overview.isPlaceholderData}
          />
        </>
      )}
    </div>
  );
}

function PeriodSelect({
  value,
  onChange,
}: {
  value: Period;
  onChange: (period: Period) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as Period)}>
      <SelectTrigger aria-label="Period" className="w-36 bg-background sm:w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {PERIODS.map((period) => (
          <SelectItem key={period.value} value={period.value}>
            {period.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Total({
  label,
  color,
  value,
  className,
  children,
}: {
  label: string;
  /** Its line in the graph. */
  color?: string;
  value: string | undefined;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cn("py-4", className)}>
      <CardContent className="flex flex-col gap-1 px-4 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          {color ? (
            <span
              className="size-2.5 rounded-[3px]"
              style={{ backgroundColor: color }}
              aria-hidden="true"
            />
          ) : null}
          {label}
        </h2>
        {value ? (
          <p className="break-words text-2xl font-bold tabular-nums">{value}</p>
        ) : (
          <Skeleton className="h-16 w-full" />
        )}
        <div className="grid gap-1 text-sm">{children}</div>
      </CardContent>
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string | number }) {
  return (
    <p className="flex items-baseline justify-between gap-3">
      <span className="opacity-80">{label}</span>
      <span className="font-medium tabular-nums">
        {typeof value === "number" ? value.toLocaleString("en-IN") : value}
      </span>
    </p>
  );
}

type Point = {
  date: string;
  income: number | null;
  expense: number | null;
  profit: number | null;
};

/** The third line is Balance beside its amount on a phone, Profit on a desktop. */
function SeriesName({ series }: { series: (typeof SERIES)[number] }) {
  if (series !== "profit") return chartConfig[series].label;
  return (
    <>
      <span className="sm:hidden">Balance</span>
      <span className="max-sm:hidden">{chartConfig.profit.label}</span>
    </>
  );
}

function CashFlowTrend({
  points,
  totals,
  faded,
}: {
  points: Point[] | undefined;
  totals: Record<(typeof SERIES)[number], number> | undefined;
  faded: boolean;
}) {
  // A single day or month has no line to draw, so its points are shown.
  const known = points?.filter((point) => point.income !== null) ?? [];

  return (
    <Card className="gap-3 py-4">
      <CardContent className="px-3 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1">
          <h2 className="text-sm font-semibold">Cash Flow Trend</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs max-sm:hidden">
            {SERIES.map((key) => (
              <li key={key} className="flex items-center gap-1.5">
                <span
                  className="size-2.5 rounded-[3px]"
                  style={{ backgroundColor: chartConfig[key].color }}
                  aria-hidden="true"
                />
                {chartConfig[key].label}
              </li>
            ))}
          </ul>
        </div>
        <ul
          className={cn(
            "mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1 px-1 sm:hidden",
            faded && "opacity-60",
          )}
        >
          {SERIES.map((key) => (
            <li key={key}>
              <span className="flex items-center gap-1.5 text-xs">
                <span
                  className="size-2.5 rounded-[3px]"
                  style={{ backgroundColor: chartConfig[key].color }}
                  aria-hidden="true"
                />
                <SeriesName series={key} />
              </span>
              {totals ? (
                <span className="text-sm font-semibold tabular-nums tracking-tight">
                  {money(totals[key])}
                </span>
              ) : (
                <Skeleton className="h-5 w-20" />
              )}
            </li>
          ))}
        </ul>

        {points ? (
          <>
            <ChartContainer
              config={chartConfig}
              className={cn(
                "mt-4 aspect-auto h-60 w-full sm:h-72 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-foreground/60",
                faded && "opacity-60",
              )}
              aria-hidden="true"
            >
              <AreaChart
                data={points}
                margin={{ left: 0, right: 24, top: 8, bottom: 0 }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  interval="equidistantPreserveStart"
                  minTickGap={6}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  width={46}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                  tickFormatter={shortMoney}
                />
                <ReferenceLine y={0} stroke="var(--border)" />
                <ChartTooltip
                  cursor={{ stroke: "var(--foreground)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const point: Point | undefined = active
                      ? payload?.[0]?.payload
                      : undefined;
                    if (!point || point.income === null) return null;
                    return (
                      <div className="grid gap-1 rounded-md border bg-background px-3 py-2 text-xs shadow-sm">
                        <p className="font-medium">{point.date}</p>
                        {SERIES.map((key) => (
                          <p
                            key={key}
                            className="flex items-center justify-between gap-4"
                          >
                            <span className="flex items-center gap-1.5">
                              <span
                                className="size-2.5 rounded-[3px]"
                                style={{
                                  backgroundColor: chartConfig[key].color,
                                }}
                              />
                              <SeriesName series={key} />
                            </span>
                            <span className="font-medium tabular-nums">
                              {money(point[key] ?? 0)}
                            </span>
                          </p>
                        ))}
                      </div>
                    );
                  }}
                />
                {SERIES.map((key) => (
                  <Area
                    key={key}
                    dataKey={key}
                    type="monotone"
                    stroke={`var(--color-${key})`}
                    fill={`var(--color-${key})`}
                    fillOpacity={0.1}
                    strokeWidth={2}
                    dot={known.length === 1 ? { r: 4, fillOpacity: 1 } : false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ChartContainer>
            <table className="sr-only">
              <caption>Cash Flow Trend</caption>
              <thead>
                <tr>
                  <th>Date</th>
                  {SERIES.map((key) => (
                    <th key={key}>{chartConfig[key].label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {known.map((point) => (
                  <tr key={point.date}>
                    <th>{point.date}</th>
                    {SERIES.map((key) => (
                      <td key={key}>{money(point[key] ?? 0)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <Skeleton className="mt-4 h-60 w-full sm:h-72" />
        )}
      </CardContent>
    </Card>
  );
}
