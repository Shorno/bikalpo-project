"use client";

import { periodDates } from "@bikalpo-project/api/services/financial-overview-figures";
import {
  type ReportAmounts,
  reportTotals,
} from "@bikalpo-project/api/services/report-figures";
import { format, parseISO } from "date-fns";
import { Download, RefreshCw } from "lucide-react";
import { useState } from "react";
import {
  PERIODS,
  type Period,
} from "@/components/features/finance/financial-overview";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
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
import { downloadCsv } from "@/lib/download-csv";
import { shortNumber, wholeTaka } from "@/lib/phone-list";
import { cn } from "@/lib/utils";

const EVERYONE = "all";

export type ReportDates = { startDate: string; endDate: string };

export type ReportRow = ReportAmounts & {
  key: string;
  number: string;
  /** "YYYY-MM-DD" */
  day: string;
  partyKey: string;
  /** The customer or supplier. */
  party: string;
  phone: string | null;
};

type RowsQuery<Row> = {
  data: Row[] | undefined;
  error: Error | null;
  isError: boolean;
  isFetching: boolean;
  isPlaceholderData: boolean;
  refetch: () => unknown;
};

type ReportLabels = {
  title: string;
  /** Customer or Supplier. */
  party: string;
  everyone: string;
  /** The number's column, and the shorter one on a phone. */
  number: string;
  shortNumber: string;
  count: string;
  amount: string;
  net: string;
  /** One row, for the list's footer. */
  noun: string;
  empty: string;
  /** The start of the exported file's name. */
  file: string;
};

type Filters = {
  period: Period;
  startDate: string;
  endDate: string;
  party: string;
};

type PartyOption = { key: string; name: string };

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

const showDay = (day: string, pattern = "d MMM yyyy") =>
  format(parseISO(day), pattern);

/**
 * Reports > Sales Report and Purchase Report for the retailer and the
 * wholesaler, as drawn in the client's CONSUMER document (user 2026-12-24):
 * the date range and customer or supplier, one line of totals, and the
 * invoices or orders. His lists have seven columns; Discount and Return are in
 * the totals and the export, by his rule of five columns a list.
 */
export function OwnerReport<Row extends ReportRow>({
  labels,
  useRows,
  onOpen,
}: {
  labels: ReportLabels;
  useRows: (dates: ReportDates) => RowsQuery<Row>;
  onOpen: (row: Row) => void;
}) {
  const isMobile = useIsMobile();
  // His drawing opens on the current year.
  const [draft, setDraft] = useState<Filters>(() => ({
    period: "this_year",
    ...datesOf("this_year"),
    party: EVERYONE,
  }));
  /** What the report shows, until Update Report is pressed. */
  const [applied, setApplied] = useState(draft);
  const [page, setPage] = useState(1);
  /** Stays in the list when the new dates have nothing of theirs. */
  const [chosen, setChosen] = useState<PartyOption | null>(null);

  const report = useRows({
    startDate: applied.startDate,
    endDate: applied.endDate,
  });
  const loaded = report.data ?? [];
  const found = partyOptions(loaded);
  const parties =
    chosen && !found.some((option) => option.key === chosen.key)
      ? [chosen, ...found]
      : found;
  const rows =
    applied.party === EVERYONE
      ? loaded
      : loaded.filter((row) => row.partyKey === applied.party);
  const totals = report.data ? reportTotals(rows) : undefined;

  const change = (next: Partial<Filters>) =>
    setDraft((current) => ({ ...current, ...next }));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">{labels.title}</h1>
          <p className="text-sm text-muted-foreground">
            {applied.startDate === applied.endDate
              ? showDay(applied.startDate)
              : `${showDay(applied.startDate)} to ${showDay(applied.endDate)}`}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => exportReport(rows, applied, labels)}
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
            <Field
              label={labels.party}
              id="report-party"
              className="lg:order-3"
            >
              <Select
                value={draft.party}
                onValueChange={(party) => {
                  change({ party });
                  setChosen(
                    parties.find((option) => option.key === party) ?? null,
                  );
                }}
              >
                <SelectTrigger
                  id="report-party"
                  className="w-full min-w-0 data-[size=default]:h-9 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value={EVERYONE}>{labels.everyone}</SelectItem>
                  {parties.map((option) => (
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
              {report.error?.message || "The report could not be loaded."}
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
          <Totals totals={totals} labels={labels} />
          <section
            aria-label={labels.title}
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
                {labels.empty}
              </p>
            ) : (
              <ReportTable
                rows={rows.slice(
                  (page - 1) * LIST_PAGE_SIZE,
                  page * LIST_PAGE_SIZE,
                )}
                labels={labels}
                isMobile={isMobile}
                onOpen={onOpen}
              />
            )}
            <ListFooter
              page={page}
              total={rows.length}
              noun={labels.noun}
              onPageChange={setPage}
            />
          </section>
        </div>
      )}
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

/** The report's customers or suppliers; two with one name show a phone. */
function partyOptions(rows: ReportRow[]): PartyOption[] {
  const parties = new Map<string, { name: string; phone: string | null }>();
  for (const row of rows) {
    if (!parties.has(row.partyKey)) {
      parties.set(row.partyKey, { name: row.party, phone: row.phone });
    }
  }
  const names = [...parties.values()].map((party) => party.name);
  return [...parties]
    .map(([key, { name, phone }]) => ({
      key,
      name:
        phone && names.filter((other) => other === name).length > 1
          ? `${name} (${phone})`
          : name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** His line of five totals, the net standing out as the result. */
function Totals({
  totals,
  labels,
}: {
  totals: ReturnType<typeof reportTotals> | undefined;
  labels: ReportLabels;
}) {
  if (!totals) return <Skeleton className="h-24 w-full sm:h-20" />;
  const items = [
    { label: labels.count, value: totals.count.toLocaleString("en-IN") },
    { label: labels.amount, value: money(totals.amount) },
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
          <dt className="text-sm sm:text-xs">{labels.net}</dt>
          <dd className="text-lg font-bold tabular-nums">
            {money(totals.net)}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function ReportTable<Row extends ReportRow>({
  rows,
  labels,
  isMobile,
  onOpen,
}: {
  rows: Row[];
  labels: ReportLabels;
  isMobile: boolean;
  onOpen: (row: Row) => void;
}) {
  return (
    <Table
      className={
        isMobile
          ? "text-[11px] min-[380px]:text-xs [&_td]:px-1 [&_td:first-child]:pl-2 [&_td:last-child]:pr-2 [&_th]:px-1 [&_th:first-child]:pl-2 [&_th:last-child]:pr-2"
          : undefined
      }
    >
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableHead>{isMobile ? labels.shortNumber : labels.number}</TableHead>
          <TableHead>Date</TableHead>
          <TableHead>{labels.party}</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Net</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.key}
            className="cursor-pointer"
            onClick={() => onOpen(row)}
          >
            <TableCell className="tabular-nums">
              <Button
                variant="link"
                className={cn(
                  "h-auto p-0 text-left text-inherit [font-size:inherit]",
                  // Whole on every phone: a long number, and any number on a
                  // narrow phone, takes more lines.
                  isMobile && "whitespace-normal",
                  row.number.length <= 20 && "min-[380px]:whitespace-nowrap",
                )}
                aria-label={`View ${row.number}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onOpen(row);
                }}
              >
                {isMobile ? shortNumber(row.number) : row.number}
              </Button>
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {showDay(row.day, isMobile ? "d MMM" : "d MMM yyyy")}
            </TableCell>
            <TableCell className={cn(isMobile && "whitespace-normal")}>
              {row.party}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {isMobile ? wholeTaka(row.amount) : money(row.amount)}
            </TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {isMobile ? wholeTaka(row.net) : money(row.net)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** All seven of his columns, for Excel. */
function exportReport(
  rows: ReportRow[],
  dates: ReportDates,
  labels: ReportLabels,
) {
  const totals = reportTotals(rows);
  const lines: Array<Array<string | number>> = [
    [
      labels.number,
      "Date",
      labels.party,
      "Amount",
      "Discount",
      "Return",
      "Net",
    ],
    ...rows.map((row) => [
      row.number,
      row.day,
      row.party,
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
  downloadCsv(
    `${labels.file}-${dates.startDate}-to-${dates.endDate}.csv`,
    lines,
  );
}
