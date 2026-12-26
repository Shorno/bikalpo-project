"use client";

import type { LucideIcon } from "lucide-react";
import {
  ArrowRightIcon,
  BarChart3Icon,
  CalendarIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  ReceiptTextIcon,
  RefreshCcwIcon,
  RotateCcwIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const BDT = "\u09F3";
const TODAY = new Date().toISOString().slice(0, 10);
const DEFAULT_YEAR = TODAY.slice(0, 4);
const DEFAULT_START_DATE = `${DEFAULT_YEAR}-01-01`;
const DEFAULT_END_DATE = TODAY;
const YEAR_OPTIONS = Array.from({ length: 4 }, (_, index) =>
  String(Number(DEFAULT_YEAR) - index),
);

const reportCards = [
  {
    description: "Invoice totals, discounts, returns, and net sales.",
    href: "/dashboard/reports/sales",
    icon: BarChart3Icon,
    title: "Sales Report",
  },
  {
    description: "Purchase orders, supplier totals, returns, and net purchase.",
    href: "/dashboard/reports/purchase",
    icon: FileTextIcon,
    title: "Purchase Report",
  },
  {
    description:
      "Supplier bills, outstanding balances, paid, and overdue dues.",
    href: "/dashboard/reports/accounts-payable",
    icon: ReceiptTextIcon,
    title: "Accounts Payable Report",
  },
  {
    description: "Customer invoices, received amounts, open dues, and overdue.",
    href: "/dashboard/reports/accounts-receivable",
    icon: ReceiptTextIcon,
    title: "Accounts Receivable Report",
  },
  {
    description: "Monthly income, purchase, expenses, and net profitability.",
    href: "/dashboard/reports/profit-loss",
    icon: BarChart3Icon,
    title: "Profit & Loss Report",
  },
];

function money(value: number) {
  return `${BDT}${value.toLocaleString("en-US")}`;
}

function csvEscape(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function exportMatrixCsv(filename: string, rows: PnlDisplayRow[]) {
  const header = ["Category", ...pnlMonths].map(csvEscape).join(",");
  const body = rows
    .filter((row) => row.kind !== "spacer")
    .map((row) =>
      [
        csvEscape(row.label),
        ...("values" in row
          ? row.values.map((value) => csvEscape(money(value)))
          : pnlMonths.map(() => csvEscape(""))),
      ].join(","),
    )
    .join("\n");
  const blob = new Blob([`${header}\n${body}`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsIndexPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-lg border bg-white text-blue-700 shadow-sm">
          <FileTextIcon className="size-5" />
        </div>
        <h1 className="text-2xl font-bold uppercase tracking-wide text-slate-950">
          Reports
        </h1>
      </div>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {reportCards.map((report) => (
          <Link
            className="group rounded-lg border bg-white p-4 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/40"
            href={report.href}
            key={report.href}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-100 group-hover:text-blue-700">
                  <report.icon className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold text-slate-950">
                    {report.title}
                  </h2>
                  <p className="mt-1 text-sm leading-5 text-slate-500">
                    {report.description}
                  </p>
                </div>
              </div>
              <ArrowRightIcon className="mt-1 size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-700" />
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}

export function ProfitLossMatrixReportPage() {
  const [reportType, setReportType] = useState("annually");
  const [year, setYear] = useState(DEFAULT_YEAR);
  const [startDate, setStartDate] = useState(DEFAULT_START_DATE);
  const [endDate, setEndDate] = useState(DEFAULT_END_DATE);

  const resetFilters = () => {
    setReportType("annually");
    setYear(DEFAULT_YEAR);
    setStartDate(DEFAULT_START_DATE);
    setEndDate(DEFAULT_END_DATE);
  };

  return (
    <ReportShell
      exportLabel="profit-loss-report.csv"
      icon={BarChart3Icon}
      onExport={() => exportMatrixCsv("profit-loss-report.csv", pnlRows)}
      title="Profit & Loss Report"
    >
      <p className="max-w-2xl text-sm text-slate-600">
        Monthly financial overview showing income, expenses, and net
        profitability.
      </p>
      <ProfitLossFilters
        endDate={endDate}
        onEndDateChange={setEndDate}
        onReportTypeChange={setReportType}
        onReset={resetFilters}
        onStartDateChange={setStartDate}
        onYearChange={(value) => {
          setYear(value);
          setStartDate(`${value}-01-01`);
          setEndDate(`${value}-07-18`);
        }}
        reportType={reportType}
        startDate={startDate}
        year={year}
      />
      <ProfitLossMatrix rows={pnlRows} />
    </ReportShell>
  );
}

function ReportShell({
  children,
  icon: Icon,
  onExport,
  title,
}: {
  children: React.ReactNode;
  exportLabel: string;
  icon: LucideIcon;
  onExport: () => void;
  title: string;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-white text-blue-700 shadow-sm">
            <Icon className="size-5" />
          </div>
          <h1 className="min-w-0 break-words text-xl font-bold uppercase leading-tight tracking-wide text-slate-950 sm:text-2xl">
            {title}
          </h1>
        </div>
        <Button
          className="h-9 w-full border-blue-200 bg-white px-4 text-blue-700 hover:bg-blue-50 sm:w-fit"
          onClick={onExport}
          type="button"
          variant="outline"
        >
          <DownloadIcon />
          Export
          <ChevronDownIcon />
        </Button>
      </div>
      {children}
    </div>
  );
}

function ProfitLossFilters({
  endDate,
  onEndDateChange,
  onReportTypeChange,
  onReset,
  onStartDateChange,
  onYearChange,
  reportType,
  startDate,
  year,
}: {
  endDate: string;
  onEndDateChange: (value: string) => void;
  onReportTypeChange: (value: string) => void;
  onReset: () => void;
  onStartDateChange: (value: string) => void;
  onYearChange: (value: string) => void;
  reportType: string;
  startDate: string;
  year: string;
}) {
  return (
    <section className="rounded-lg border bg-white p-3 shadow-sm sm:p-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_auto] xl:items-start">
        <div className="space-y-4">
          <FieldLabel>Date Range</FieldLabel>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[170px_170px_200px_200px]">
            <div>
              <FieldLabel>Report Type</FieldLabel>
              <Select onValueChange={onReportTypeChange} value={reportType}>
                <SelectTrigger className="mt-2 h-10 w-full bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="annually">Annually</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>Choose Year</FieldLabel>
              <Select onValueChange={onYearChange} value={year}>
                <SelectTrigger className="mt-2 h-10 w-full bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {YEAR_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <FieldLabel>Start Date</FieldLabel>
              <DateInput
                ariaLabel="Profit and loss start date"
                className="mt-2"
                onChange={onStartDateChange}
                value={startDate}
              />
            </div>
            <div>
              <FieldLabel>End Date</FieldLabel>
              <DateInput
                ariaLabel="Profit and loss end date"
                className="mt-2"
                onChange={onEndDateChange}
                value={endDate}
              />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap xl:justify-end">
          <Button
            className="h-10 w-full bg-blue-700 px-5 hover:bg-blue-800 sm:w-auto"
            type="button"
          >
            <RefreshCcwIcon />
            Generate Report
          </Button>
          <Button
            className="h-10 w-full border-slate-300 bg-white px-5 sm:w-auto"
            onClick={onReset}
            type="button"
            variant="outline"
          >
            <RotateCcwIcon />
            Reset Filter
          </Button>
        </div>
      </div>
    </section>
  );
}

function DateInput({
  ariaLabel,
  className,
  onChange,
  value,
}: {
  ariaLabel: string;
  className?: string;
  onChange: (value: string) => void;
  value: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Input
        aria-label={ariaLabel}
        className="h-10 bg-white pr-9"
        onChange={(event) => onChange(event.target.value)}
        type="date"
        value={value}
      />
      <CalendarIcon className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
      {children}
    </div>
  );
}

const pnlMonths = [
  "Jan 2026",
  "Feb 2026",
  "Mar 2026",
  "Apr 2026",
  "May 2026",
  "Jun 2026",
  "Jul 2026",
];

type PnlDisplayRow =
  | { kind: "section"; label: string }
  | { kind: "value"; label: string; strong?: boolean; values: number[] }
  | { kind: "spacer"; label: string };

const zeroValues = Array.from({ length: pnlMonths.length }, () => 0);

const pnlRows: PnlDisplayRow[] = [
  { kind: "section", label: "Income" },
  { kind: "value", label: "Sales", values: zeroValues },
  { kind: "value", label: "Others", values: zeroValues },
  { kind: "value", label: "Total Sales", strong: true, values: zeroValues },
  { kind: "spacer", label: "income-spacer" },
  { kind: "section", label: "Cost of Goods Sold" },
  { kind: "value", label: "Purchase", values: zeroValues },
  { kind: "value", label: "Total Purchase", strong: true, values: zeroValues },
  { kind: "value", label: "Gross Profit", strong: true, values: zeroValues },
  { kind: "spacer", label: "cogs-spacer" },
  { kind: "section", label: "Expenses" },
  { kind: "value", label: "Cost of Goods Sold", values: zeroValues },
  { kind: "value", label: "Sales Return", values: zeroValues },
  { kind: "value", label: "Other Expenses", values: zeroValues },
  { kind: "value", label: "Total Expense", strong: true, values: zeroValues },
  { kind: "spacer", label: "expense-spacer" },
  { kind: "section", label: "Net Profit" },
  { kind: "value", label: "Net Profit", strong: true, values: zeroValues },
];

function ProfitLossMatrix({ rows }: { rows: PnlDisplayRow[] }) {
  return (
    <section className="overflow-hidden rounded-lg border bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="sticky left-0 z-10 bg-slate-50 px-4 py-3 font-semibold">
                Category
              </th>
              {pnlMonths.map((month) => (
                <th className="px-4 py-3 text-right font-semibold" key={month}>
                  {month}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              if (row.kind === "spacer") {
                return (
                  <tr key={row.label}>
                    <td
                      className="h-4 bg-slate-50/60"
                      colSpan={pnlMonths.length + 1}
                    />
                  </tr>
                );
              }

              if (row.kind === "section") {
                return (
                  <tr key={row.label}>
                    <td
                      className="bg-slate-100 px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-700"
                      colSpan={pnlMonths.length + 1}
                    >
                      {row.label}
                    </td>
                  </tr>
                );
              }

              return (
                <tr className="hover:bg-slate-50/80" key={row.label}>
                  <td
                    className={cn(
                      "sticky left-0 bg-white px-4 py-3 text-slate-700",
                      row.strong && "font-bold text-slate-950",
                    )}
                  >
                    {row.label}
                  </td>
                  {row.values.map((value, index) => (
                    <td
                      className={cn(
                        "px-4 py-3 text-right tabular-nums text-slate-700",
                        row.strong && "font-bold text-slate-950",
                      )}
                      key={`${row.label}-${pnlMonths[index]}`}
                    >
                      {money(value)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
