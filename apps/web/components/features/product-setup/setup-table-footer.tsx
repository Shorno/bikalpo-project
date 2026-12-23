"use client";

import { ListPager } from "@/components/features/lists/list-footer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const SETUP_PAGE_SIZE_OPTIONS = [30, 50, 100] as const;

interface SetupTableFooterProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Change the row limit and reset the owning table to its first page. */
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  disabled?: boolean;
  ariaLabel?: string;
}

export function SetupTableFooter({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = SETUP_PAGE_SIZE_OPTIONS,
  disabled = false,
  ariaLabel = "Table pagination",
}: SetupTableFooterProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.max(1, Math.min(page, pageCount));
  const firstRow = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastRow = Math.min(currentPage * pageSize, total);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex items-center justify-between gap-3 text-xs text-muted-foreground"
    >
      <p className="tabular-nums">
        {firstRow}–{lastRow} of {total}
      </p>
      <div className="flex items-center gap-3">
        <Select
          disabled={disabled}
          onValueChange={(value) => onPageSizeChange(Number(value))}
          value={String(pageSize)}
        >
          <SelectTrigger
            aria-label="Rows per page"
            className="w-28 text-xs shadow-none data-[size=default]:h-8 max-md:hidden"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {pageSizeOptions.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option} rows
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ListPager
          page={currentPage}
          pageCount={pageCount}
          onPageChange={onPageChange}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
