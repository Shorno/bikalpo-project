"use client";

import { useQuery } from "@tanstack/react-query";
import { BarChart3, Store } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo, useState } from "react";

import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDebounce } from "@/hooks/use-debounce";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

import {
  type OfferPortal,
  type OfferStatus,
  offerApi,
  offerMoney,
} from "./offer-shared";
import { OfferDataTable } from "./offer-data-table";
import { OfferPerformanceDialog } from "./offer-performance";

const ALL = "all";

type OfferKind = "discount" | "combo" | "order_total";

// FilterSelect adds the "All" choice itself.
const STATUS_OPTIONS: Array<{ id: OfferStatus; name: string }> = [
  { id: "active", name: "Active" },
  { id: "scheduled", name: "Scheduled" },
  { id: "expired", name: "Expired" },
  { id: "draft", name: "Draft" },
];

const TYPE_OPTIONS: Array<{ id: OfferKind; name: string }> = [
  { id: "discount", name: "Discount" },
  { id: "combo", name: "Combo" },
  { id: "order_total", name: "Order Total" },
];

const KIND_LABEL: Record<OfferKind, string> = {
  discount: "Discount",
  combo: "Combo",
  order_total: "Order Total",
};

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

type OfferRow = {
  id: number;
  templateName: string;
  name: string;
  type: "percentage" | "flat" | "buy_x_get_y";
  orderTotal: boolean;
  minimumOrderAmount: number;
  discount: string;
  endDate: Date | string;
  status: OfferStatus;
};

function offerKind(row: OfferRow): OfferKind {
  if (row.orderTotal) return "order_total";
  return row.type === "buy_x_get_y" ? "combo" : "discount";
}

/** What the buyer does and what they get, as in the client's table. */
function benefitStructure(row: OfferRow) {
  if (row.type === "buy_x_get_y") return "Buy X → Get Y";
  const off = row.discount.replace(/\s*OFF$/i, " Off").replace(/৳\s+/, "৳");
  if (row.orderTotal) {
    return `Order ৳${offerMoney(row.minimumOrderAmount)}+ → ${off}`;
  }
  return off;
}

/**
 * Offer Performance list (client 2026-12-21): the offer list's header,
 * search and filters, then Template Name · Type · Benefit Structure ·
 * Validity · Action; View opens one offer's performance.
 */
export function OfferPerformanceList({ portal }: { portal: OfferPortal }) {
  const api = offerApi(portal);
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [type, setType] = useState(ALL);
  const debouncedSearch = useDebounce(search.trim(), 300);
  const hasFilters = Boolean(search) || status !== ALL || type !== ALL;

  const dashboardQuery = useQuery(
    api.getDashboard.queryOptions({
      input: {
        search: debouncedSearch || undefined,
        status: status === ALL ? undefined : (status as OfferStatus),
      },
    }),
  );
  const data = dashboardQuery.data;
  const rows = ((data?.offers ?? []) as OfferRow[]).filter(
    (row) => type === ALL || offerKind(row) === type,
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const open = (id: number) => setSelectedId(id);
  const columns = useMemo<ColumnDef<OfferRow>[]>(
    () => [
      {
        id: "template",
        header: "Template Name",
        meta: { width: "26%", mobileWidth: "30%" },
        cell: ({ row }) => (
          <>
            <div className="font-medium">{row.original.templateName}</div>
          </>
        ),
      },
      {
        id: "type",
        header: "Type",
        meta: { width: "14%", mobileWidth: "18%" },
        cell: ({ row }) => KIND_LABEL[offerKind(row.original)],
      },
      {
        id: "benefit",
        header: "Benefit Structure",
        meta: { width: "26%", mobileWidth: "28%" },
        cell: ({ row }) => benefitStructure(row.original),
      },
      {
        id: "validity",
        header: "Validity",
        meta: { width: "18%", mobileWidth: "24%", className: "tabular-nums" },
        cell: ({ row }) => (
          <span
            className={cn(
              row.original.status === "expired" && "text-muted-foreground",
            )}
          >
            {dateFormat.format(new Date(row.original.endDate))}
          </span>
        ),
      },
      {
        id: "action",
        header: "Action",
        // Phone: tapping the row opens it, as on the offer list.
        meta: { width: "16%", hideOnMobile: true, className: "text-right" },
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              open(row.original.id);
            }}
          >
            View
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5 pb-10">
      <header className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-start gap-3.5 p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
            <BarChart3 className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight">
              Offer performance
            </h1>
            <Badge variant="outline" className="gap-1.5 font-normal">
              <Store className="size-3" /> {data?.shop.name ?? "Store"}
            </Badge>
          </div>
        </div>
      </header>

      <CatalogFilterPanel
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search offer or product"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setType(ALL);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Status"
          value={status}
          options={STATUS_OPTIONS}
          onValueChange={setStatus}
        />
        <FilterSelect
          compact={isMobile}
          label="Type"
          value={type}
          options={TYPE_OPTIONS}
          onValueChange={setType}
        />
      </CatalogFilterPanel>

      <OfferDataTable
        label="Offer performance"
        columns={columns}
        data={rows}
        isLoading={dashboardQuery.isLoading}
        emptyMessage="No offers found"
        onRowClick={(row) => open(row.id)}
      />

      <OfferPerformanceDialog
        portal={portal}
        offerId={selectedId}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
