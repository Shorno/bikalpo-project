"use client";

import type { ProfitLossMonth } from "@bikalpo-project/api/services/profit-loss-report-figures";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { downloadCsv } from "@/lib/download-csv";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { type ReportDates, reportMoney, showDay } from "./owner-report";

const FIRST_YEAR = 2020;

/** Stays in place while the months scroll, with a line on its right. */
const FIXED =
  "sticky left-0 z-10 after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border";

type Line = {
  label: string;
  value: keyof Omit<ProfitLossMonth, "month">;
  total?: boolean;
};

/** The client's lines, in his order (CONSUMER document). */
const SECTIONS: Array<{ title: string; lines: Line[] }> = [
  {
    title: "Income",
    lines: [
      { label: "Sales", value: "sales" },
      { label: "Others", value: "others" },
      { label: "Total Sales", value: "totalSales", total: true },
    ],
  },
  {
    title: "Cost of Goods Sold",
    lines: [
      { label: "Purchase", value: "purchase" },
      { label: "Total Purchase", value: "purchase", total: true },
      { label: "Gross Profit", value: "grossProfit", total: true },
    ],
  },
  {
    title: "Expenses",
    lines: [
      { label: "Cost of Goods Sold", value: "purchase" },
      { label: "Sales Return", value: "salesReturn" },
      { label: "Other Expenses", value: "otherExpenses" },
      { label: "Total Expense", value: "totalExpense", total: true },
    ],
  },
];

const wholeYear = (year: number): ReportDates => ({
  startDate: `${year}-01-01`,
  endDate: `${year}-12-31`,
});

const monthName = (month: string) => showDay(`${month}-01`, "MMM yyyy");

/**
 * The retailer's and the wholesaler's Profit & Loss Report: the top of the
 * client's report.pdf (2026-12-27) over the months of his CONSUMER document.
 */
export function ProfitLossMonthsReport() {
  const thisYear = new Date().getFullYear();
  const [dates, setDates] = useState(() => wholeYear(thisYear));
  const report = useQuery({
    ...orpc.ownerReports.profitLoss.queryOptions({ input: dates }),
    placeholderData: keepPreviousData,
  });
  const months = report.data?.months;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <BarChart3 className="size-5 shrink-0 text-primary" />
          <h1 className="text-xl font-bold tracking-tight">
            Profit &amp; Loss Report
          </h1>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Export"
          title="Export"
          disabled={!months?.length || report.isPlaceholderData}
          onClick={() => months && exportReport(months, dates)}
        >
          <Download />
        </Button>
      </header>

      <Card className="py-3 sm:py-4">
        <CardContent className="grid gap-2 px-3 sm:gap-3 sm:px-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Date Range</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh"
              title="Refresh"
              disabled={report.isFetching}
              onClick={() => void report.refetch()}
            >
              <RefreshCw className={cn(report.isFetching && "animate-spin")} />
            </Button>
          </div>
          <div className="grid grid-cols-[0.75fr_1fr_1fr] gap-1.5 sm:max-w-2xl sm:gap-3">
            <Field label="Choose Year" id="profit-loss-year">
              <Select
                value={dates.startDate.slice(0, 4)}
                onValueChange={(year) => setDates(wholeYear(Number(year)))}
              >
                <SelectTrigger
                  id="profit-loss-year"
                  className="w-full px-2 text-xs data-[size=default]:h-9 sm:px-3 sm:text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {Array.from(
                    { length: thisYear - FIRST_YEAR + 1 },
                    (_, index) => String(thisYear - index),
                  ).map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Start Date" id="profit-loss-start">
              <DatePicker
                id="profit-loss-start"
                label="Start Date"
                className="px-2 text-xs sm:px-2.5 sm:text-sm [&_svg]:mr-0 sm:[&_svg]:mr-2"
                value={dates.startDate}
                onChange={(startDate) =>
                  startDate &&
                  setDates({
                    startDate,
                    endDate:
                      dates.endDate < startDate ? startDate : dates.endDate,
                  })
                }
                displayFormat="dd/MM/yyyy"
                fromYear={FIRST_YEAR}
                disableFuture
                closeOnSelect
              />
            </Field>
            <Field label="End Date" id="profit-loss-end">
              <DatePicker
                id="profit-loss-end"
                label="End Date"
                className="px-2 text-xs sm:px-2.5 sm:text-sm [&_svg]:mr-0 sm:[&_svg]:mr-2"
                value={dates.endDate}
                onChange={(endDate) =>
                  endDate &&
                  setDates({
                    endDate,
                    startDate:
                      dates.startDate > endDate ? endDate : dates.startDate,
                  })
                }
                displayFormat="dd/MM/yyyy"
                fromYear={FIRST_YEAR}
                closeOnSelect
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      {report.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              {report.error?.message || "The report could not be loaded."}
            </p>
            <Button variant="outline" onClick={() => void report.refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : !months ? (
        <Skeleton className="h-96 w-full" />
      ) : months.length === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          These dates have not come yet.
        </p>
      ) : (
        <MonthsTable
          months={months}
          className={cn(report.isPlaceholderData && "opacity-60")}
        />
      )}
    </div>
  );
}

function Field({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function MonthsTable({
  months,
  className,
}: {
  months: ProfitLossMonth[];
  className?: string;
}) {
  const box = useRef<HTMLElement>(null);

  // Where not every month fits, it opens on the newest, with whole months
  // only: the last one takes the room that would show a slice of another.
  useEffect(() => {
    const scroller = box.current?.querySelector<HTMLElement>(
      "[data-slot=table-container]",
    );
    const [category, ...heads] =
      scroller?.querySelectorAll<HTMLElement>("thead th") ?? [];
    const newest = heads[months.length - 1];
    if (!scroller || !category || !newest) return;
    newest.style.paddingLeft = "";
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    let spare = scroller.clientWidth - category.offsetWidth;
    for (const head of heads.reverse()) {
      if (head.offsetWidth > spare) break;
      spare -= head.offsetWidth;
    }
    const padding = Number.parseFloat(getComputedStyle(newest).paddingLeft);
    const content = document.createRange();
    content.selectNodeContents(newest);
    // The amounts can be wider than the month's name.
    const free =
      newest.clientWidth - content.getBoundingClientRect().width - 2 * padding;
    newest.style.paddingLeft = `${padding + free + spare}px`;
    scroller.scrollLeft = scroller.scrollWidth;
  }, [months]);

  const row = ({ label, value, total }: Line, strong = false) => (
    <TableRow
      key={label}
      className={cn(
        total && "font-semibold",
        strong && "bg-primary text-primary-foreground hover:bg-primary",
      )}
    >
      <TableCell className={cn(FIXED, strong ? "bg-primary" : "bg-card")}>
        {label}
      </TableCell>
      {months.map((month) => (
        <TableCell key={month.month} className="text-right tabular-nums">
          {reportMoney(month[value])}
        </TableCell>
      ))}
    </TableRow>
  );

  return (
    <section
      ref={box}
      aria-label="Profit & Loss Report"
      className={cn("overflow-hidden rounded-lg border bg-card", className)}
    >
      <Table className="text-xs sm:text-sm">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(FIXED, "bg-card")}>Category</TableHead>
            {months.map(({ month }) => (
              <TableHead key={month} className="text-right">
                {monthName(month)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {SECTIONS.flatMap(({ title, lines }) => [
            <TableRow key={`${title} heading`} className="hover:bg-transparent">
              <TableHead
                scope="rowgroup"
                className={cn(
                  FIXED,
                  "h-9 bg-muted text-xs uppercase tracking-wide text-muted-foreground",
                )}
              >
                {title}
              </TableHead>
              <TableCell colSpan={months.length} className="bg-muted" />
            </TableRow>,
            ...lines.map((line) => row(line)),
          ])}
          {row({ label: "Net Profit", value: "netProfit", total: true }, true)}
        </TableBody>
      </Table>
    </section>
  );
}

function exportReport(months: ProfitLossMonth[], dates: ReportDates) {
  downloadCsv(`profit-loss-report-${dates.startDate}-to-${dates.endDate}.csv`, [
    ["Category", ...months.map(({ month }) => monthName(month))],
    ...SECTIONS.flatMap(({ title, lines }) => [
      [title],
      ...lines.map(({ label, value }) => [
        label,
        ...months.map((month) => month[value]),
      ]),
    ]),
    ["Net Profit", ...months.map((month) => month.netProfit)],
  ]);
}
