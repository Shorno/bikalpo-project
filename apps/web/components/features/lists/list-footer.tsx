"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Rows a list shows per page. */
export const LIST_PAGE_SIZE = 30;

/** "1 / 2" with Previous and Next; disabled at the ends, never hidden. */
export function ListPager({
  page,
  pageCount,
  onPageChange,
  disabled = false,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  return (
    <nav aria-label="Pages" className="flex shrink-0 items-center gap-2">
      <span className="tabular-nums">
        {page} / {pageCount}
      </span>
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        disabled={disabled || page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
        type="button"
      >
        <ChevronLeft className="size-4" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        disabled={disabled || page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
        type="button"
      >
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}

/**
 * The one footer every list has (client 2026-12-23): "1–30 of 45 orders" on
 * the left, the pager on the right. Nothing while the list is empty.
 */
export function ListFooter({
  page,
  total,
  noun,
  pageSize = LIST_PAGE_SIZE,
  onPageChange,
  note,
}: {
  page: number;
  total: number | undefined;
  /** One row, e.g. "order"; an "s" is added for the rest. */
  noun: string;
  pageSize?: number;
  onPageChange: (page: number) => void;
  /** Extra words after the count. */
  note?: ReactNode;
}) {
  if (!total) return null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const first = (current - 1) * pageSize + 1;
  const last = Math.min(current * pageSize, total);

  return (
    <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
      <p className="tabular-nums">
        {first}–{last} of {total} {total === 1 ? noun : `${noun}s`}
        {note ? <> · {note}</> : null}
      </p>
      <ListPager
        page={current}
        pageCount={pageCount}
        onPageChange={onPageChange}
      />
    </footer>
  );
}
