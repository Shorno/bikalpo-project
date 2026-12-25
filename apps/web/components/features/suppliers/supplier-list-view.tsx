"use client";

import { useQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { ListFooter } from "@/components/features/lists/list-footer";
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
import { shortPartyId, wholeTaka } from "@/lib/phone-list";
import { cn } from "@/lib/utils";
import { SUPPLIER_PORTALS, type SupplierPortal } from "./supplier-portal";

const ALL = "all";
// 30 rows a page, as on Purchase Orders (client 2026-12-12).
const PAGE_SIZE = 30;

// The same Date Range options as the Purchase Orders filter.
const DATE_RANGES = [
  { id: "today", name: "Today" },
  { id: "7d", name: "Last 7 days" },
  { id: "month", name: "This month" },
  { id: "year", name: "This year" },
];

const STATUSES = [
  { id: "active", name: "Active" },
  { id: "inactive", name: "Inactive" },
];

function rangeStart(range: string) {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (range) {
    case "today":
      return day;
    case "7d":
      return new Date(day.getFullYear(), day.getMonth(), day.getDate() - 6);
    case "month":
      return new Date(now.getFullYear(), now.getMonth(), 1);
    case "year":
      return new Date(now.getFullYear(), 0, 1);
    default:
      return null;
  }
}

const money = (value: number) => `৳ ${value.toLocaleString("en-IN")}`;

/**
 * The retailer's Suppliers and Connected Suppliers lists (client review
 * 2026-12-12): the purchase filter, no KPI cards, and exactly the client's
 * columns: ID, Supplier Name, Location, Purchase, Action. Purchase covers the
 * last 12 months unless a range is picked; only the footer note says so.
 */
export function SupplierListView({
  kind,
  title,
  detailBase,
  action,
  portal = "shop",
}: {
  portal?: SupplierPortal;
  kind: "manual" | "connected" | "all";
  title: string;
  detailBase: string;
  /** Header button, e.g. Add Supplier. */
  action?: ReactNode;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [range, setRange] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [name, setName] = useState(ALL);
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const input = {
    kind,
    search: debouncedSearch || undefined,
    status: status === ALL ? undefined : (status as "active" | "inactive"),
    name: name === ALL ? undefined : name,
    dateFrom: rangeStart(range)?.toISOString(),
  };
  const list = useQuery({
    queryKey: [
      SUPPLIER_PORTALS[portal].queryRoot,
      "supplierPage",
      "list",
      input,
    ],
    queryFn: () => SUPPLIER_PORTALS[portal].list(input),
  });

  const suppliers = list.data?.suppliers ?? [];
  const totalPages = Math.max(1, Math.ceil(suppliers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = suppliers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const hasFilters =
    Boolean(search) || range !== ALL || status !== ALL || name !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const href = (key: string) => `${detailBase}/${encodeURIComponent(key)}`;
  // The period is said once, in the note under the table (client 2026-12-14).
  const purchaseLabel = "Purchase";
  const columns = 5;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        {action}
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by supplier, ID, phone or location"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setRange(ALL);
          setStatus(ALL);
          setName(ALL);
          setPage(1);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={range}
          options={DATE_RANGES}
          onValueChange={filterChange(setRange)}
        />
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUSES}
          onValueChange={filterChange(setStatus)}
        />
        <FilterSelect
          compact={isMobile}
          label="Name"
          value={name}
          options={(list.data?.names ?? []).map((item) => ({
            id: item.value,
            name: item.label,
          }))}
          onValueChange={filterChange(setName)}
        />
      </CatalogFilterPanel>

      <section
        aria-label={`${title} list`}
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table
          className={
            isMobile ? "table-fixed text-xs [&_td]:px-1 [&_th]:px-1" : undefined
          }
        >
          {isMobile ? (
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[22%]" />
              <col className="w-[21%]" />
              <col className="w-[24%]" />
              <col className="w-[11%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>ID</TableHead>
              <TableHead>{isMobile ? "Name" : "Supplier Name"}</TableHead>
              <TableHead>Location</TableHead>
              <TableHead className="text-right">
                {isMobile ? "Purchase" : purchaseLabel}
              </TableHead>
              <TableHead className="text-right">
                {isMobile ? <span className="sr-only">Action</span> : "Action"}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.isLoading ? (
              Array.from({ length: 5 }, (_, index) => (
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
                  className="h-24 text-center text-muted-foreground"
                >
                  Suppliers could not be loaded.{" "}
                  <button
                    type="button"
                    className="font-medium text-foreground underline"
                    onClick={() => list.refetch()}
                  >
                    Try again
                  </button>
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns}
                  className="h-24 text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No suppliers match these filters."
                    : kind === "connected"
                      ? "No connected suppliers yet."
                      : kind === "all"
                        ? "No suppliers yet. Add one, or order from a wholesaler's store."
                        : "No suppliers yet. Use Add Supplier to add one."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={`${row.kind}:${row.key}`}
                  className="cursor-pointer"
                  onClick={() => router.push(href(row.key))}
                >
                  <TableCell
                    className={cn(
                      "tabular-nums text-muted-foreground",
                      isMobile && "whitespace-normal",
                    )}
                    title={row.code ?? undefined}
                  >
                    {(isMobile && row.code
                      ? shortPartyId(row.code)
                      : row.code) ?? "—"}
                  </TableCell>
                  <TableCell className={cn(isMobile && "whitespace-normal")}>
                    <Link
                      href={href(row.key)}
                      onClick={(event) => event.stopPropagation()}
                      className={cn(
                        "font-medium hover:underline",
                        isMobile && "line-clamp-2",
                      )}
                    >
                      {row.name}
                    </Link>
                  </TableCell>
                  <TableCell
                    className={
                      isMobile
                        ? "whitespace-normal"
                        : "max-w-40 truncate xl:max-w-64"
                    }
                    title={row.location ?? undefined}
                  >
                    {row.location ? (
                      <span className={cn(isMobile && "line-clamp-2")}>
                        {row.location}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {isMobile ? wholeTaka(row.purchase) : money(row.purchase)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      asChild
                      size={isMobile ? "icon" : "sm"}
                      variant={isMobile ? "outline" : "ghost"}
                      className={
                        isMobile ? "size-7" : "h-8 gap-1.5 px-2 text-primary"
                      }
                    >
                      <Link
                        href={href(row.key)}
                        aria-label={`View ${row.name}`}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Eye className={isMobile ? "size-3.5" : "size-4"} />
                        {isMobile ? null : "View"}
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <ListFooter
          page={currentPage}
          total={suppliers.length}
          noun="supplier"
          onPageChange={setPage}
          note={
            range === ALL
              ? "Purchase covers the last 12 months"
              : "Purchase in the chosen range"
          }
        />
      </section>
    </div>
  );
}
