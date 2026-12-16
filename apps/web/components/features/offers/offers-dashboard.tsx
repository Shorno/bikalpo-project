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
  Search,
  Store,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import {
  type CreationOptions,
  FieldLabel,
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
  offerShortDate,
  SummaryLine,
  useOfferCustomers,
} from "./offer-shared";

const STATUS_OPTIONS: Array<{ value: OfferStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "scheduled", label: "Scheduled" },
  { value: "expired", label: "Expired" },
  { value: "draft", label: "Draft" },
];

const TYPE_OPTIONS: Array<{ value: OfferType | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "percentage", label: "Discount %" },
  { value: "flat", label: "Flat Discount" },
  { value: "buy_x_get_y", label: "Buy X Get Y" },
];

const DATE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
] as const;

/** The offer list; View opens the offer read-only in the create form's modal. */
export function OffersDashboard({ portal }: { portal: OfferPortal }) {
  const api = offerApi(portal);
  const { basePath, listSubtitle } = OFFER_PORTALS[portal];
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<OfferStatus | "all">("all");
  const [type, setType] = useState<OfferType | "all">("all");
  const [dateRange, setDateRange] = useState<"today" | "week" | "month" | null>(
    null,
  );

  const dashboardQuery = useQuery(
    api.getDashboard.queryOptions({
      input: {
        search: search || undefined,
        status: status === "all" ? undefined : status,
        type: type === "all" ? undefined : type,
        dateRange: dateRange ?? undefined,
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
              <p className="mt-1 text-sm text-muted-foreground">
                Showing {data?.showing ?? "All Offers"}
              </p>
            </div>
          </div>
          <Button asChild className="shrink-0 gap-2">
            <Link href={`${basePath}/new`}>
              <Plus className="size-4" /> Create offer
            </Link>
          </Button>
        </div>
        <div className="grid grid-cols-2 border-t bg-muted/20 [&>*:nth-child(-n+2)]:border-b [&>*:nth-child(2n)]:border-r-0 md:grid-cols-4 md:[&>*]:border-b-0 md:[&>*:nth-child(2n)]:border-r md:[&>*:last-child]:border-r-0">
          <Metric label="Total Offers" value={data?.kpis.total ?? 0} />
          <Metric label="Active" value={data?.kpis.active ?? 0} />
          <Metric label="Scheduled" value={data?.kpis.scheduled ?? 0} />
          <Metric label="Expired" value={data?.kpis.expired ?? 0} />
        </div>
      </header>

      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Search className="size-4 text-muted-foreground" />
            Search &amp; filter
          </div>
          <div className="grid gap-4 xl:grid-cols-[minmax(18rem,1.25fr)_1fr_1fr_1fr]">
            <div>
              <FieldLabel>Offer name or product</FieldLabel>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search offers…"
                  className="pl-9"
                />
              </div>
            </div>
            <FilterGroup
              label="Status"
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
            />
            <FilterGroup
              label="Type"
              options={TYPE_OPTIONS}
              value={type}
              onChange={setType}
            />
            <FilterGroup
              label="Date range"
              options={DATE_OPTIONS}
              value={dateRange}
              onChange={(value) =>
                setDateRange(value === dateRange ? null : value)
              }
            />
          </div>
        </div>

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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
              <tr>
                {[
                  "Offer ID",
                  "Offer Name",
                  "Product",
                  "Type",
                  "Discount",
                  "Validity",
                  "Status",
                  "Action",
                ].map((label) => (
                  <th key={label} className="px-4 py-3 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {dashboardQuery.isLoading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center">
                    <Loader2 className="mx-auto size-6 animate-spin text-primary" />
                  </td>
                </tr>
              ) : !data?.offers.length ? (
                <tr>
                  <td colSpan={8} className="py-20 text-center">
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
                    className="transition-colors hover:bg-muted/20"
                  >
                    <td className="px-4 py-4 font-mono text-xs text-muted-foreground">
                      {offer.code}
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium">{offer.name}</div>
                    </td>
                    <td className="max-w-[220px] truncate px-4 py-4 text-muted-foreground">
                      {offer.product}
                    </td>
                    <td className="px-4 py-4">{offer.typeLabel}</td>
                    <td className="px-4 py-4 font-mono font-semibold tabular-nums">
                      {offer.discount}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 font-mono text-xs tabular-nums">
                      {offerShortDate(offer.startDate)}–
                      {offerShortDate(offer.endDate)}
                    </td>
                    <td className="px-4 py-4">
                      <OfferStatusBadge status={offer.status} />
                    </td>
                    <td className="px-4 py-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedId(offer.id)}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
            className={cn(
              "rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
              value === option.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="border-r px-5 py-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
        {value}
      </div>
    </div>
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
