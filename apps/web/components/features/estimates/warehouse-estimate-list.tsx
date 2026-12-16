"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  EstimateListPhoneColumns,
  EstimateStatusBadge,
  shortEstimateId,
} from "@/components/features/estimates/estimate-detail-parts";
import {
  ESTIMATE_STATUS_LABEL,
  ESTIMATE_STATUS_TONE,
} from "@/components/features/estimates/warehouse-estimate-detail";
import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

const ALL = "all";
const PAGE_SIZE = 30;
const BASE = "/warehouse/dashboard/estimates";

type EstimateStatus =
  | "draft"
  | "pending"
  | "sent"
  | "approved"
  | "rejected"
  | "converted";

/** Which estimates: ones the wholesaler sent, or ones it received. */
export type EstimateSide = "sent" | "received";

// A received estimate is only seen once it is sent to the buyer.
const STATUS_OPTIONS: Record<EstimateSide, EstimateStatus[]> = {
  sent: ["draft", "pending", "sent", "approved", "rejected", "converted"],
  received: ["sent", "approved", "rejected", "converted"],
};

const DISCOUNT_OPTIONS = [
  { id: "above_5", name: "Above 5% (approval)" },
  { id: "above_10", name: "10% and above" },
];

const money = (value: string | number | null | undefined) =>
  `৳${Number(value ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * The wholesaler's estimate list (client 2026-12-14): the Suppliers /
 * Customers search bar with only the Status and Discount filters, and the
 * client's columns ID, Name, Item, Amount, Status. Sent estimates sit under
 * Sales Management, received ones under Purchase Management.
 */
export function WarehouseEstimateList({ side }: { side: EstimateSide }) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [discount, setDiscount] = useState(ALL);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const input = {
    search: debouncedSearch || undefined,
    direction: side,
    status: status as EstimateStatus | "all",
    discountLevel: discount as "all" | "above_5" | "above_10",
    dateRange: "all" as const,
    sortBy: "latest" as const,
    page,
    limit: PAGE_SIZE,
  };
  const list = useQuery({
    queryKey: ["warehouseEstimate", "list", input],
    queryFn: () => orpc.warehouseEstimate.listEstimates.call(input),
  });

  const estimates = list.data?.estimates ?? [];
  const totalPages = list.data?.pagination?.totalPages ?? 1;
  const totalCount = list.data?.pagination?.totalCount ?? 0;
  const hasFilters = Boolean(search) || status !== ALL || discount !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Estimates</h1>
          <p className="text-sm text-muted-foreground">
            {side === "sent"
              ? "Estimates you and your salesmen sent to customers."
              : "Estimates your suppliers sent you."}
          </p>
        </div>
        {side === "sent" ? (
          <Button asChild>
            <Link href={`${BASE}/create`}>
              <Plus className="size-4" />
              Create Estimate
            </Link>
          </Button>
        ) : null}
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder={
          side === "sent"
            ? "Search by estimate ID, customer, phone or salesman"
            : "Search by estimate ID or supplier"
        }
        gridClassName="grid-cols-2"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setDiscount(ALL);
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUS_OPTIONS[side].map((value) => ({
            id: value,
            name: ESTIMATE_STATUS_LABEL[value],
          }))}
          onValueChange={filterChange(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Discount"
          value={discount}
          options={DISCOUNT_OPTIONS}
          onValueChange={filterChange(setDiscount)}
        />
      </CatalogFilterPanel>

      <section
        aria-label="Estimate list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        {/* The Purchase Order list's columns, on a phone too (client
            2026-12-17): ID, Name, Item, Amount and the status as an icon. */}
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? <EstimateListPhoneColumns /> : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead className="text-right">Item</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className={isMobile ? "text-center" : "text-right"}>
                {isMobile ? <span className="sr-only">Status</span> : "Status"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 6 }).map((_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows
                <TableRow key={index}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-32 text-center text-sm text-destructive"
                >
                  Could not load estimates.{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => list.refetch()}
                  >
                    Retry
                  </button>
                </TableCell>
              </TableRow>
            ) : estimates.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="h-32 text-center text-sm text-muted-foreground"
                >
                  {hasFilters
                    ? "No estimates match these filters."
                    : side === "sent"
                      ? "No estimates sent yet."
                      : "No estimates received yet."}
                </TableCell>
              </TableRow>
            ) : (
              estimates.map((row) => {
                const href = `${BASE}/${row.id}`;
                const rowStatus = row.status as EstimateStatus;
                return (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell
                      className={cn(
                        "tabular-nums text-muted-foreground",
                        isMobile && "truncate",
                      )}
                    >
                      <Link
                        href={href}
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium text-foreground hover:underline"
                      >
                        {isMobile
                          ? shortEstimateId(row.estimateNumber)
                          : row.estimateNumber}
                      </Link>
                    </TableCell>
                    <TableCell className={cn(isMobile && "truncate")}>
                      <span className="block max-w-64 truncate font-medium">
                        {row.counterparty?.name ?? "—"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.itemCount.toLocaleString("en-BD")}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {isMobile
                        ? Number(row.total ?? 0).toLocaleString("en-IN")
                        : money(row.total)}
                    </TableCell>
                    <TableCell
                      className={isMobile ? "text-center" : "text-right"}
                    >
                      <EstimateStatusBadge
                        status={rowStatus}
                        label={ESTIMATE_STATUS_LABEL[rowStatus]}
                        tone={ESTIMATE_STATUS_TONE[rowStatus]}
                        iconOnly={isMobile}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {totalCount > PAGE_SIZE ? (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Page {page} of {totalPages} · {totalCount} estimates
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
