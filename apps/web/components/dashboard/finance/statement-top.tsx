"use client";

import {
  ChevronDownIcon,
  DownloadIcon,
  Loader2,
  RefreshCcwIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";

/** The title and Export of Profit & Loss and Balance Sheet, in one row. */
export function StatementHeader({
  title,
  note,
  onExport,
}: {
  title: string;
  note?: string;
  /** Left out while there is nothing to export. */
  onExport?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <h1 className="whitespace-nowrap text-lg font-bold text-slate-950 sm:text-3xl">
          {title}
        </h1>
        {note ? <p className="text-sm text-slate-500 sm:mt-1">{note}</p> : null}
      </div>
      <Button
        className="h-9 rounded-full border-blue-600 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 hover:text-blue-800 has-[>svg]:px-2.5 sm:h-10 sm:px-5 sm:text-sm sm:has-[>svg]:px-5"
        disabled={!onExport}
        onClick={onExport}
        type="button"
        variant="outline"
      >
        <DownloadIcon />
        Export
        <ChevronDownIcon />
      </Button>
    </div>
  );
}

/**
 * The client's Date Range (CONSUMER document): its name beside Update Report,
 * over the year and the two dates. A computer has them all in one line.
 */
export function StatementDates({
  startDate,
  endDate,
  year,
  yearOptions,
  isFetching,
  onStartDateChange,
  onEndDateChange,
  onYearChange,
  onRefresh,
}: {
  startDate: string;
  endDate: string;
  year: number;
  yearOptions: number[];
  isFetching: boolean;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onYearChange: (value: string) => void;
  onRefresh: () => void;
}) {
  const isMobile = useIsMobile();
  const date = (
    label: string,
    value: string,
    onChange: (value: string) => void,
  ) => (
    <DatePicker
      className="border-blue-200 bg-white px-2 text-xs sm:px-2.5 sm:text-sm [&_svg]:mr-0 sm:[&_svg]:mr-2"
      closeOnSelect
      displayFormat={isMobile ? "d MMM yy" : "d MMM yyyy"}
      fromYear={2020}
      label={label}
      onChange={(next) => next && onChange(next)}
      toYear={yearOptions.at(-1)}
      value={value}
    />
  );
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-4">
      <span className="text-sm font-medium text-slate-900">Date Range</span>
      <Button
        className="h-9 rounded-full bg-blue-600 px-4 hover:bg-blue-700 lg:order-last lg:px-5"
        disabled={isFetching}
        onClick={onRefresh}
        type="button"
      >
        {isFetching ? <Loader2 className="animate-spin" /> : <RefreshCcwIcon />}
        Update Report
      </Button>
      <div className="col-span-2 grid grid-cols-[0.8fr_1fr_1fr] gap-2 sm:gap-3 lg:col-span-1">
        <Select onValueChange={onYearChange} value={String(year)}>
          <SelectTrigger
            aria-label="Year"
            className="w-full border-blue-200 bg-white px-2 text-xs data-[size=default]:h-9 sm:px-3 sm:text-sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {yearOptions.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {date("Start date", startDate, onStartDateChange)}
        {date("End date", endDate, onEndDateChange)}
      </div>
    </div>
  );
}
