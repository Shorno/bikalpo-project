"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Eye, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { CustomerFormDialog } from "./customer-form-dialog";
import {
  CUSTOMER_PORTALS,
  CUSTOMER_QUERY_ROOT,
  type CustomerPortal,
} from "./customer-portal";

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

/**
 * Customers list for the retailer and the wholesaler (client review
 * 2026-12-12): the Purchase Orders filter, no KPI cards, 30 rows a page and
 * the client's columns: ID, Name, Location, Orders, Action.
 */
export function CustomerListView({ portal }: { portal: CustomerPortal }) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [range, setRange] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [name, setName] = useState(ALL);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const debouncedSearch = useDebounce(search.trim(), 300);
  const config = CUSTOMER_PORTALS[portal];

  const input = {
    search: debouncedSearch || undefined,
    status: status === ALL ? undefined : (status as "active" | "inactive"),
    name: name === ALL ? undefined : name,
    dateFrom: rangeStart(range)?.toISOString(),
  };
  const list = useQuery({
    queryKey: [CUSTOMER_QUERY_ROOT, portal, "list", input],
    queryFn: () => orpc.customerPage.list.call(input),
  });

  const customers = list.data?.customers ?? [];
  const totalPages = Math.max(1, Math.ceil(customers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const rows = customers.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const hasFilters =
    Boolean(search) || range !== ALL || status !== ALL || name !== ALL;
  const filterChange = (set: (value: string) => void) => (value: string) => {
    set(value);
    setPage(1);
  };
  const columns = isMobile ? 4 : 5;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Customers</h1>
        <Button onClick={() => setAdding(true)}>
          <Plus className="size-4" />
          Add Customer
        </Button>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={filterChange(setSearch)}
        searchPlaceholder="Search by customer, ID, phone or location"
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
        aria-label="Customer list"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[40%]" />
              <col className="w-[18%]" />
              <col className="w-[18%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>ID</TableHead>
              <TableHead>Name</TableHead>
              {isMobile ? null : <TableHead>Location</TableHead>}
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Action</TableHead>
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
                  Customers could not be loaded.{" "}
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
                  className="h-24 whitespace-normal text-center text-muted-foreground"
                >
                  {hasFilters
                    ? "No customers match these filters."
                    : "No customers yet. Add one, or they appear here after their first completed online order."}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const href = config.detailHref(row.key);
                return (
                  <TableRow
                    key={row.key}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                  >
                    <TableCell
                      className={cn(
                        "tabular-nums text-muted-foreground",
                        isMobile && "truncate",
                      )}
                      title={row.code ?? undefined}
                    >
                      {row.code ?? "—"}
                    </TableCell>
                    <TableCell className={cn(isMobile && "truncate")}>
                      <Link
                        href={href}
                        onClick={(event) => event.stopPropagation()}
                        className="font-medium hover:underline"
                      >
                        {row.name}
                      </Link>
                      {isMobile && row.location ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {row.location}
                        </p>
                      ) : null}
                    </TableCell>
                    {isMobile ? null : (
                      <TableCell
                        className="max-w-40 truncate xl:max-w-64"
                        title={row.location ?? undefined}
                      >
                        {row.location ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">
                      {row.orders.toLocaleString("en-IN")}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className={cn(
                          "h-8 gap-1.5 px-2 text-primary",
                          isMobile && "h-7 px-1.5 text-xs",
                        )}
                      >
                        <Link
                          href={href}
                          aria-label={`View ${row.name}`}
                          onClick={(event) => event.stopPropagation()}
                        >
                          {isMobile ? null : <Eye className="size-4" />}
                          View
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
        <footer className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs text-muted-foreground">
          <p>
            {customers.length}{" "}
            {customers.length === 1 ? "customer" : "customers"}
            {range === ALL ? null : " · Orders in the chosen range"}
          </p>
          {totalPages > 1 ? (
            <nav aria-label="Pages" className="flex items-center gap-2">
              <span className="tabular-nums">
                {currentPage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
                aria-label="Next page"
              >
                <ChevronRight className="size-4" />
              </Button>
            </nav>
          ) : null}
        </footer>
      </section>

      <CustomerFormDialog
        portal={portal}
        open={adding}
        onOpenChange={setAdding}
      />
    </div>
  );
}
