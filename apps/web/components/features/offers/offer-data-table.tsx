"use client";

import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type RowData,
  useReactTable,
} from "@tanstack/react-table";
import { Loader2 } from "lucide-react";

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

declare module "@tanstack/react-table" {
  // biome-ignore lint/correctness/noUnusedVariables: TanStack's own generics.
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Classes for the column's cells and its header. */
    className?: string;
    /** Column width on desktop and on a phone (table-fixed). */
    width?: string;
    mobileWidth?: string;
    hideOnMobile?: boolean;
  }
}

/**
 * The offer pages' list (client 2026-12-21): a TanStack table in the app's
 * table style, whose header row is only the column names.
 */
export function OfferDataTable<TData>({
  columns,
  data,
  isLoading,
  emptyMessage,
  onRowClick,
  label,
}: {
  columns: ColumnDef<TData>[];
  data: TData[];
  isLoading: boolean;
  emptyMessage: string;
  onRowClick?: (row: TData) => void;
  label: string;
}) {
  const isMobile = useIsMobile();
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    state: {
      columnVisibility: Object.fromEntries(
        columns.map((column, index) => [
          column.id ?? String(index),
          !(isMobile && column.meta?.hideOnMobile),
        ]),
      ),
    },
  });
  const visible = table.getVisibleLeafColumns();

  return (
    <section
      aria-label={label}
      className="overflow-hidden rounded-xl border bg-card"
    >
      <Table
        className={cn(
          "table-fixed",
          isMobile && "text-xs [&_td]:px-2 [&_th]:px-2",
        )}
      >
        <colgroup>
          {visible.map((column) => (
            <col
              key={column.id}
              style={{
                width: isMobile
                  ? column.columnDef.meta?.mobileWidth
                  : column.columnDef.meta?.width,
              }}
            />
          ))}
        </colgroup>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="bg-muted/40 hover:bg-muted/40">
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={cn(
                    "whitespace-normal",
                    header.column.columnDef.meta?.className,
                  )}
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={visible.length} className="py-16">
                <Loader2 className="mx-auto size-6 animate-spin text-primary" />
              </TableCell>
            </TableRow>
          ) : table.getRowModel().rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={visible.length}
                className="py-20 text-center text-sm font-semibold"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                className={onRowClick ? "cursor-pointer" : undefined}
                onClick={() => onRowClick?.(row.original)}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      "whitespace-normal align-top",
                      cell.column.columnDef.meta?.className,
                    )}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </section>
  );
}
