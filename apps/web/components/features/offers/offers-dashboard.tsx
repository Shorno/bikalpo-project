"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  Loader2,
  Megaphone,
  Pause,
  Pencil,
  Plus,
  Store,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { CatalogFilterPanel } from "@/components/features/product/components/catalog-layout";
import { FilterSelect } from "@/components/features/product/components/product-catalog-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useDebounce } from "@/hooks/use-debounce";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

import {
  type CreationOptions,
  OFFER_PORTALS,
  type OfferDetail,
  OfferFormSteps,
  type OfferPortal,
  type OfferStatus,
  OfferStatusBadge,
  type OfferType,
  offerApi,
  offerFormFromDetail,
  offerMoney,
  SummaryLine,
  useOfferCustomers,
} from "./offer-shared";

const ALL = "all";

// FilterSelect adds the "All" choice itself.
const STATUS_OPTIONS: Array<{ id: OfferStatus; name: string }> = [
  { id: "active", name: "Active" },
  { id: "scheduled", name: "Scheduled" },
  { id: "expired", name: "Expired" },
  { id: "draft", name: "Draft" },
];

const TYPE_OPTIONS: Array<{ id: OfferType; name: string }> = [
  { id: "percentage", name: "Discount %" },
  { id: "flat", name: "Flat Discount" },
  { id: "buy_x_get_y", name: "Buy X Get Y" },
];

const DATE_OPTIONS: Array<{ id: "today" | "week" | "month"; name: string }> = [
  { id: "today", name: "Today" },
  { id: "week", name: "This Week" },
  { id: "month", name: "This Month" },
];

/** The offer list; View opens the offer read-only in the create form's modal. */
export function OffersDashboard({ portal }: { portal: OfferPortal }) {
  const api = offerApi(portal);
  const { basePath, listSubtitle } = OFFER_PORTALS[portal];
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [type, setType] = useState(ALL);
  const [dateRange, setDateRange] = useState(ALL);
  const isMobile = useIsMobile();
  const debouncedSearch = useDebounce(search.trim(), 300);
  const hasFilters =
    Boolean(search) || status !== ALL || type !== ALL || dateRange !== ALL;

  const dashboardQuery = useQuery(
    api.getDashboard.queryOptions({
      input: {
        search: debouncedSearch || undefined,
        status: status === ALL ? undefined : (status as OfferStatus),
        type: type === ALL ? undefined : (type as OfferType),
        dateRange:
          dateRange === ALL
            ? undefined
            : (dateRange as "today" | "week" | "month"),
      },
    }),
  );

  const actionMutation = useMutation({
    mutationFn: (input: {
      id: number;
      action: "activate" | "pause" | "deactivate";
    }) => api.setAction.call(input),
    onSuccess: async () => {
      toast.success("Offer status updated");
      await queryClient.invalidateQueries({ queryKey: api.getDashboard.key() });
      await queryClient.invalidateQueries({ queryKey: api.getDetail.key() });
    },
    onError: (error) => toast.error(error.message),
  });

  const data = dashboardQuery.data;
  return (
    <div className="space-y-5 pb-10">
      <header className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
              <Megaphone className="size-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight">
                  My offers
                </h1>
                <Badge variant="outline" className="gap-1.5 font-normal">
                  <Store className="size-3" /> {data?.shop.name ?? "Store"}
                </Badge>
              </div>
            </div>
          </div>
          <Button asChild className="shrink-0 gap-2">
            <Link href={`${basePath}/new`}>
              <Plus className="size-4" /> Create offer
            </Link>
          </Button>
        </div>
      </header>

      {/* Search and three filters, the Purchase Order list's layout (client 2026-12-20). */}
      <CatalogFilterPanel
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by offer name or product"
        hasFilters={hasFilters}
        onClear={() => {
          setSearch("");
          setStatus(ALL);
          setType(ALL);
          setDateRange(ALL);
        }}
      >
        <FilterSelect
          compact={isMobile}
          label="Date Range"
          value={dateRange}
          options={DATE_OPTIONS}
          onValueChange={setDateRange}
        />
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

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Offer list</h2>
            <p className="text-xs text-muted-foreground">{listSubtitle}</p>
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {data?.offers.length ?? 0} result
            {data?.offers.length === 1 ? "" : "s"}
          </span>
        </div>
        {/* Four columns per the client's offer list (2026-12-21): Template
            Name · Product Name · Offer · Action (status dot + View). */}
        <table
          className={cn(
            "w-full table-fixed text-sm",
            isMobile && "text-xs [&_td]:px-2 [&_th]:px-2",
          )}
        >
          <colgroup>
            <col className={isMobile ? "w-[37%]" : "w-[32%]"} />
            <col className={isMobile ? "w-[33%]" : "w-[30%]"} />
            <col className={isMobile ? "w-[22%]" : "w-[20%]"} />
            <col className={isMobile ? "w-[8%]" : "w-[18%]"} />
          </colgroup>
          <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Template Name</th>
              <th className="px-4 py-3 font-medium">Product Name</th>
              <th className="px-4 py-3 font-medium">Offer</th>
              <th className="px-4 py-3 text-right font-medium">
                {isMobile ? <span className="sr-only">Status</span> : "Action"}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {dashboardQuery.isLoading ? (
              <tr>
                <td colSpan={4} className="py-16 text-center">
                  <Loader2 className="mx-auto size-6 animate-spin text-primary" />
                </td>
              </tr>
            ) : !data?.offers.length ? (
              <tr>
                <td colSpan={4} className="py-20 text-center">
                  <span className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl border bg-muted/30 text-muted-foreground">
                    <Megaphone className="size-5" />
                  </span>
                  <div className="text-sm font-semibold">No offers found</div>
                </td>
              </tr>
            ) : (
              data.offers.map((offer) => (
                <tr
                  key={offer.id}
                  className="cursor-pointer transition-colors hover:bg-muted/20"
                  onClick={() => setSelectedId(offer.id)}
                >
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium">{offer.templateName}</div>
                    {/* The seller's own name for it, when it has one. */}
                    {offer.name !== offer.templateName ? (
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {offer.name}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 align-top">{offer.productName}</td>
                  <td className="px-4 py-3 align-top font-medium tabular-nums">
                    {offer.offer}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <span className="flex items-center justify-end gap-2">
                      <StatusDot status={offer.status} />
                      {/* Phone: tapping the row opens the View (client 2026-12-21). */}
                      {isMobile ? null : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedId(offer.id);
                          }}
                        >
                          View
                        </Button>
                      )}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-semibold">
          <AlertTriangle className="size-4 text-muted-foreground" /> Alerts
        </div>
        <div className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <AlertRow
            count={data?.alerts.expiringToday ?? 0}
            label="Offers expiring today"
          />
          <AlertRow
            count={data?.alerts.lowPerformance ?? 0}
            label="Offer low performance"
          />
          <AlertRow
            count={data?.alerts.startingTomorrow ?? 0}
            label="Scheduled offer starting tomorrow"
          />
        </div>
      </section>

      <OfferViewDialog
        portal={portal}
        offerId={selectedId}
        onClose={() => setSelectedId(null)}
        acting={actionMutation.isPending}
        onAction={(action) =>
          selectedId && actionMutation.mutate({ id: selectedId, action })
        }
      />
    </div>
  );
}

/** The create form, read-only, for one saved offer; Edit opens the full page. */
function OfferViewDialog({
  portal,
  offerId,
  onClose,
  acting,
  onAction,
}: {
  portal: OfferPortal;
  offerId: number | null;
  onClose: () => void;
  acting: boolean;
  onAction: (action: "pause" | "deactivate") => void;
}) {
  const api = offerApi(portal);
  const router = useRouter();
  const open = offerId !== null;
  const detailQuery = useQuery({
    ...api.getDetail.queryOptions({ input: { id: offerId ?? 1 } }),
    enabled: open,
  });
  const optionsQuery = useQuery({
    ...api.getCreationOptions.queryOptions({ input: {} }),
    enabled: open,
  });
  const detail = detailQuery.data as OfferDetail | undefined;
  const form = useMemo(
    () => (detail ? offerFormFromDetail(detail) : null),
    [detail],
  );
  const customers = useOfferCustomers(
    portal,
    open && detail?.targetType === "specific_customers",
  );
  const loading = detailQuery.isLoading || optionsQuery.isLoading;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="flex max-h-[94vh] grid-rows-none flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-14">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
              <Eye className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-lg">
                  {detail?.name ?? "Offer details"}
                </DialogTitle>
                {detail ? <OfferStatusBadge status={detail.status} /> : null}
              </div>
              <DialogDescription className="mt-0.5 font-mono text-xs">
                {detail?.code ?? ""} · View only
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="thin-scrollbar flex-1 overflow-y-auto bg-background px-5 sm:px-7">
          {loading || !detail || !form ? (
            <div className="flex min-h-[420px] items-center justify-center">
              <Loader2 className="size-7 animate-spin text-primary" />
            </div>
          ) : (
            <div className="mx-auto max-w-3xl">
              <OfferFormSteps
                form={form}
                setForm={() => {}}
                options={optionsQuery.data as CreationOptions | undefined}
                customers={customers}
                detail={detail}
              />
              <section className="space-y-4 border-t py-6">
                <div className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-primary">
                    08
                  </span>
                  <h2 className="text-sm font-semibold">
                    Performance Snapshot
                  </h2>
                </div>
                <div className="space-y-2 text-sm">
                  <SummaryLine
                    label="Orders Applied"
                    value={String(detail.performance.ordersApplied)}
                  />
                  <SummaryLine
                    label="Total Discount"
                    value={`৳ ${offerMoney(detail.performance.totalDiscount)}`}
                  />
                  <SummaryLine
                    label="Sales Generated"
                    value={`৳ ${offerMoney(detail.performance.salesGenerated)}`}
                  />
                </div>
              </section>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t bg-background px-5 py-3">
          <div className="mx-auto flex max-w-3xl flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onAction("pause")}
              disabled={!detail || acting || detail.status === "expired"}
            >
              <Pause className="mr-2 h-4 w-4" /> Pause
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onAction("deactivate")}
              disabled={!detail || acting || detail.status === "expired"}
              className="text-red-700 hover:text-red-800"
            >
              <XCircle className="mr-2 h-4 w-4" /> Deactivate
            </Button>
            <Button
              type="button"
              disabled={!detail}
              onClick={() =>
                detail &&
                router.push(
                  `${OFFER_PORTALS[portal].basePath}/${detail.id}/edit`,
                )
              }
            >
              <Pencil className="mr-2 h-4 w-4" /> Edit Offer
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Green while running; the word is kept for screen readers and a tooltip. */
function StatusDot({ status }: { status: OfferStatus }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span
      title={label}
      className={cn(
        "size-2.5 shrink-0 rounded-full",
        status === "active"
          ? "bg-emerald-500"
          : status === "scheduled"
            ? "bg-amber-400"
            : "bg-zinc-300",
      )}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
}

function AlertRow({ count, label }: { count: number; label: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-muted px-2 font-mono text-xs font-semibold tabular-nums">
        {count}
      </span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}
