"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  EstimateListPhoneColumns,
  EstimateStatusBadge,
  shortEstimateId,
} from "@/components/features/estimates/estimate-detail-parts";
import {
  RECEIVED_ESTIMATE_STATUS,
  receivedEstimateStatus,
} from "@/components/features/estimates/retailer-estimate-detail";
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

const STATUS_OPTIONS = (["waiting", "rejected", "converted"] as const).map(
  (id) => ({ id, name: RECEIVED_ESTIMATE_STATUS[id].label }),
);
const DISCOUNT_OPTIONS = [
  { id: "above_5", name: "Above 5%" },
  { id: "above_10", name: "10% and above" },
];

const money = (value: string | number | null | undefined) =>
  `৳${Number(value ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * Purchase Management → Estimates for the retailer (client 2026-12-14): the
 * estimates wholesalers sent, on the Suppliers / Customers search bar with
 * the Status and Discount filters. A row opens it to Accept or Reject.
 */
export default function RetailerEstimatesPage() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [discount, setDiscount] = useState(ALL);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search.trim().toLowerCase(), 300);

  const list = useQuery({
    queryKey: ["retailerEstimates", "list"],
    queryFn: () => orpc.customer.getEstimatesByCustomer.call(),
  });

  const rows = useMemo(() => {
    return (list.data?.estimates ?? []).filter((row) => {
      if (status !== ALL && receivedEstimateStatus(row.status) !== status) {
        return false;
      }
      const percent = Number(row.discountPercent ?? 0);
      if (discount === "above_5" && percent <= 5) return false;
      if (discount === "above_10" && percent < 10) return false;
      if (!debouncedSearch) return true;
      return [
        row.estimateNumber,
        row.warehouse?.warehouseName,
        row.warehouse?.name,
        row.warehouse?.phoneNumber,
        row.salesman?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(debouncedSearch);
    });
  }, [list.data, status, discount, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = rows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const hasFilters = Boolean(search) || status !== ALL || discount !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const columns = 5;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Estimates</h1>
        <p className="text-sm text-muted-foreground">
          Estimates your wholesalers sent you. Open one to accept it as an order
          or reject it.
        </p>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by estimate ID or wholesaler"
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
          options={STATUS_OPTIONS}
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
              Array.from({ length: 5 }).map((_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows
                <TableRow key={index}>
                  <TableCell colSpan={columns}>
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : list.isError ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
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
            ) : pageRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-32 text-center text-sm text-muted-foreground"
                >
                  {hasFilters
                    ? "No estimates match these filters."
                    : "No estimates received yet."}
                </TableCell>
              </TableRow>
            ) : (
              pageRows.map((row) => {
                const href = `/dashboard/estimates/${row.id}`;
                const shown =
                  RECEIVED_ESTIMATE_STATUS[receivedEstimateStatus(row.status)];
                const supplier =
                  row.warehouse?.warehouseName || row.warehouse?.name || "—";
                return (
                  <TableRow
                    key={row.id}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell
                      className={cn("tabular-nums", isMobile && "truncate")}
                    >
                      <Link
                        href={href}
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium hover:underline"
                      >
                        {isMobile
                          ? shortEstimateId(row.estimateNumber)
                          : row.estimateNumber}
                      </Link>
                    </TableCell>
                    <TableCell className={cn(isMobile && "truncate")}>
                      <span className="block max-w-64 truncate font-medium">
                        {supplier}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.items.length}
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
                        status={receivedEstimateStatus(row.status)}
                        label={shown.label}
                        tone={shown.tone}
                        iconOnly={isMobile}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {rows.length > PAGE_SIZE ? (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Page {currentPage} of {totalPages} · {rows.length} estimates
            </span>
            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous page"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next page"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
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
