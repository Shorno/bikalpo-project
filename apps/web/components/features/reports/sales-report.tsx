"use client";

import { periodDates } from "@bikalpo-project/api/services/financial-overview-figures";
import {
  type SalesReportRow,
  salesReportTotals,
} from "@bikalpo-project/api/services/sales-report-figures";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Download, RefreshCw } from "lucide-react";
import { type ComponentProps, useState } from "react";
import {
  PERIODS,
  type Period,
} from "@/components/features/finance/financial-overview";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import {
  SaleDetailDialog,
  type SaleRef,
} from "@/components/features/sales/sales-page";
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
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

const ALL_CUSTOMERS = "all";

type Filters = {
  period: Period;
  startDate: string;
  endDate: string;
  customer: string;
};

type CustomerOption = { key: string; name: string };

const today = () => format(new Date(), "yyyy-MM-dd");

/** The dates of a ready-made choice; a report has nothing after today. */
function datesOf(period: Period) {
  const dates = periodDates({ period }, today());
  return {
    startDate: dates.startDate,
    endDate: dates.endDate > today() ? today() : dates.endDate,
  };
}

const money = (value: number) =>
  `${value < 0 ? "-" : ""}৳ ${Math.abs(value).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

/** Whole taka without the sign, for the narrow phone columns. */
const shortMoney = (value: number) =>
  value.toLocaleString("en-IN", { maximumFractionDigits: 0 });

const showDay = (day: string, pattern = "d MMM yyyy") =>
  format(parseISO(day), pattern);

/**
 * Reports > Sales Report for the retailer and the wholesaler, as drawn in the
 * client's CONSUMER document (user 2026-12-24): the date range and customer,
 * one line of totals, and the invoices. His list has seven columns; Discount
 * and Return are in the totals, the export and the invoice's own window, by
 * his rule of five columns a list.
 */
export function SalesReport({
  detailKey,
  loadDetail,
}: Pick<ComponentProps<typeof SaleDetailDialog>, "detailKey" | "loadDetail">) {
  const isMobile = useIsMobile();
  // His drawing opens on the current year.
  const [draft, setDraft] = useState<Filters>(() => ({
    period: "this_year",
    ...datesOf("this_year"),
    customer: ALL_CUSTOMERS,
  }));
  /** What the report shows, until Update Report is pressed. */
  const [applied, setApplied] = useState(draft);
  const [page, setPage] = useState(1);
  const [sale, setSale] = useState<SaleRef | null>(null);
  /** Stays in the list when the new dates have no sale of theirs. */
  const [chosen, setChosen] = useState<CustomerOption | null>(null);

  const report = useQuery({
    ...orpc.ownerReports.sales.queryOptions({
      input: { startDate: applied.startDate, endDate: applied.endDate },
    }),
    placeholderData: keepPreviousData,
  });
  const loaded = report.data?.rows ?? [];
  const found = customerOptions(loaded);
  const customers =
    chosen && !found.some((option) => option.key === chosen.key)
      ? [chosen, ...found]
      : found;
  const rows =
    applied.customer === ALL_CUSTOMERS
      ? loaded
      : loaded.filter((row) => row.customerKey === applied.customer);
  const totals = report.data ? salesReportTotals(rows) : undefined;

  const change = (next: Partial<Filters>) =>
    setDraft((current) => ({ ...current, ...next }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">Sales Report</h1>
          <p className="text-sm text-muted-foreground">
            {applied.startDate === applied.endDate
              ? showDay(applied.startDate)
              : `${showDay(applied.startDate)} to ${showDay(applied.endDate)}`}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => exportReport(rows, applied)}
          disabled={rows.length === 0}
        >
          <Download />
          Export
        </Button>
      </header>

      <Card className="py-3 sm:py-4">
        <CardContent className="px-3 sm:px-4">
          <form
            className="grid grid-cols-2 items-end gap-x-2 gap-y-3 sm:gap-3 lg:grid-cols-[1fr_1fr_1fr_1.3fr_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              setApplied(draft);
              setPage(1);
              void report.refetch();
            }}
          >
            <Field label="Date Range" id="report-period">
              <Select
                value={draft.period}
                onValueChange={(value) => {
                  const period = value as Period;
                  change({
                    period,
                    ...(period === "custom" ? {} : datesOf(period)),
                  });
                }}
              >
                <SelectTrigger
                  id="report-period"
                  className="w-full data-[size=default]:h-9"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  {PERIODS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Customer" id="report-customer" className="lg:order-3">
              <Select
                value={draft.customer}
                onValueChange={(customer) => {
                  change({ customer });
                  setChosen(
                    customers.find((option) => option.key === customer) ?? null,
                  );
                }}
              >
                <SelectTrigger
                  id="report-customer"
                  className="w-full min-w-0 data-[size=default]:h-9 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value={ALL_CUSTOMERS}>All Customers</SelectItem>
                  {customers.map((option) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="From" id="report-from" className="lg:order-1">
              <DatePicker
                id="report-from"
                label="From"
                value={draft.startDate}
                onChange={(startDate) =>
                  startDate &&
                  change({
                    period: "custom",
                    startDate,
                    endDate:
                      draft.endDate < startDate ? startDate : draft.endDate,
                  })
                }
                displayFormat="d MMM yyyy"
                fromYear={2020}
                disableFuture
                closeOnSelect
              />
            </Field>
            <Field label="To" id="report-to" className="lg:order-2">
              <DatePicker
                id="report-to"
                label="To"
                value={draft.endDate}
                onChange={(endDate) =>
                  endDate &&
                  change({
                    period: "custom",
                    endDate,
                    startDate:
                      draft.startDate > endDate ? endDate : draft.startDate,
                  })
                }
                displayFormat="d MMM yyyy"
                fromYear={2020}
                disableFuture
                closeOnSelect
              />
            </Field>
            <Button
              type="submit"
              className="col-span-2 h-9 lg:order-4 lg:col-span-1"
              disabled={report.isFetching}
            >
              <RefreshCw className={cn(report.isFetching && "animate-spin")} />
              Update Report
            </Button>
          </form>
        </CardContent>
      </Card>

      {report.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              {report.error.message || "The report could not be loaded."}
            </p>
            <Button variant="outline" onClick={() => report.refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-4",
            report.isPlaceholderData && "opacity-60",
          )}
        >
          <Totals totals={totals} />
          <section
            aria-label="Invoices"
            className="overflow-hidden rounded-lg border bg-card"
          >
            {!report.data ? (
              <div className="grid gap-2 p-4">
                {[1, 2, 3, 4, 5].map((line) => (
                  <Skeleton key={line} className="h-8 w-full" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-muted-foreground">
                No sales in these dates.
              </p>
            ) : (
              <ReportTable
                rows={rows.slice(
                  (page - 1) * LIST_PAGE_SIZE,
                  page * LIST_PAGE_SIZE,
                )}
                isMobile={isMobile}
                onOpen={(row) => setSale({ kind: row.kind, id: row.id })}
              />
            )}
            <ListFooter
              page={page}
              total={rows.length}
              noun="invoice"
              onPageChange={setPage}
            />
          </section>
        </div>
      )}

      <SaleDetailDialog
        sale={sale}
        detailKey={detailKey}
        loadDetail={loadDetail}
        onClose={() => setSale(null)}
      />
    </div>
  );
}

function Field({
  label,
  id,
  className,
  children,
}: {
  label: string;
  id: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** The customers of the report by name; two with one name show a phone. */
function customerOptions(rows: SalesReportRow[]): CustomerOption[] {
  const customers = new Map<string, { name: string; phone: string | null }>();
  for (const row of rows) {
    if (!customers.has(row.customerKey)) {
      customers.set(row.customerKey, { name: row.customer, phone: row.phone });
    }
  }
  const names = [...customers.values()].map((customer) => customer.name);
  return [...customers]
    .map(([key, { name, phone }]) => ({
      key,
      name:
        phone && names.filter((other) => other === name).length > 1
          ? `${name} (${phone})`
          : name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** His line of five totals, Net Sales standing out as the result. */
function Totals({
  totals,
}: {
  totals: ReturnType<typeof salesReportTotals> | undefined;
}) {
  if (!totals) return <Skeleton className="h-24 w-full sm:h-20" />;
  const items = [
    { label: "Total Invoice", value: totals.invoices.toLocaleString("en-IN") },
    { label: "Total Sales", value: money(totals.amount) },
    { label: "Discount", value: money(totals.discount) },
    { label: "Return", value: money(totals.returned) },
  ];
  return (
    <Card className="overflow-hidden py-0">
      <dl className="grid grid-cols-2 sm:grid-cols-[repeat(4,1fr)_1.2fr]">
        {items.map((item) => (
          <div
            key={item.label}
            className="border-b px-3 py-2.5 odd:border-r sm:border-r sm:border-b-0 sm:px-4 sm:py-3.5"
          >
            <dt className="text-xs text-muted-foreground">{item.label}</dt>
            <dd className="font-semibold tabular-nums sm:text-lg">
              {item.value}
            </dd>
          </div>
        ))}
        <div className="col-span-2 flex items-center justify-between bg-primary px-3 py-2.5 text-primary-foreground sm:col-span-1 sm:block sm:px-4 sm:py-3.5">
          <dt className="text-sm sm:text-xs">Net Sales</dt>
          <dd className="text-lg font-bold tabular-nums">
            {money(totals.net)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function ReportTable({
  rows,
  isMobile,
  onOpen,
}: {
  rows: SalesReportRow[];
  isMobile: boolean;
  onOpen: (row: SalesReportRow) => void;
}) {
  return (
    <Table
      className={
        isMobile ? "table-fixed text-xs [&_td]:px-1.5 [&_th]:px-1.5" : undefined
      }
    >
      {isMobile ? (
        <colgroup>
          <col className="w-[35%]" />
          <col className="w-[15%]" />
          <col className="w-[18%]" />
          <col className="w-[16%]" />
          <col className="w-[16%]" />
        </colgroup>
      ) : null}
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableHead>{isMobile ? "Invoice" : "Invoice No"}</TableHead>
          <TableHead>Date</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Net</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={`${row.kind}:${row.id}`}
            className="cursor-pointer"
            onClick={() => onOpen(row)}
          >
            <TableCell
              className={cn("tabular-nums", isMobile && "truncate")}
              title={row.invoiceNumber}
            >
              <Button
                variant="link"
                className="h-auto max-w-full p-0 text-inherit [font-size:inherit]"
                aria-label={`View ${row.invoiceNumber}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(row);
                }}
              >
                <span className="truncate">
                  {isMobile
                    ? row.invoiceNumber.replace(/^INV-/, "")
                    : row.invoiceNumber}
                </span>
              </Button>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {showDay(row.day, isMobile ? "d MMM" : "d MMM yyyy")}
            </TableCell>
            <TableCell className="truncate" title={row.customer}>
              {row.customer}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {isMobile ? shortMoney(row.amount) : money(row.amount)}
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {isMobile ? shortMoney(row.net) : money(row.net)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** All seven of his columns, for Excel. */
function exportReport(rows: SalesReportRow[], dates: Filters) {
  const cell = (value: string | number) => {
    const text = String(value);
    // A name that starts like a formula must stay text in Excel.
    const safe =
      typeof value === "string" && /^[=+\-@\t\r]/.test(text)
        ? `'${text}`
        : text;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const totals = salesReportTotals(rows);
  const lines: Array<Array<string | number>> = [
    ["Invoice No", "Date", "Customer", "Amount", "Discount", "Return", "Net"],
    ...rows.map((row) => [
      row.invoiceNumber,
      row.day,
      row.customer,
      row.amount,
      row.discount,
      row.returned,
      row.net,
    ]),
    [
      "Total",
      "",
      "",
      totals.amount,
      totals.discount,
      totals.returned,
      totals.net,
    ],
  ];
  const csv = lines.map((line) => line.map(cell).join(",")).join("\n");
  // The mark at the start lets Excel read Bangla names.
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `sales-report-${dates.startDate}-to-${dates.endDate}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
