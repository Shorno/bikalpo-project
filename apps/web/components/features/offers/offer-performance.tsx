"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Loader2, Pause, Pencil, XCircle } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  OFFER_PORTALS,
  type OfferDetail,
  type OfferPortal,
  OfferStatusBadge,
  offerApi,
  offerMoney,
} from "./offer-shared";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

function formatDate(value: Date | string) {
  return dateFormat.format(new Date(value));
}

/** "2026-09-01" → "01 Sep". */
function trendDay(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

/**
 * One offer's performance in a modal, like the offer View (client
 * 2026-12-21), per the client's Offer Performance layout: details,
 * configuration, summary, a day-by-day trend, what is left of the offer,
 * and Edit / Pause / Stop.
 */
export function OfferPerformanceDialog({
  portal,
  offerId,
  onClose,
}: {
  portal: OfferPortal;
  offerId: number | null;
  onClose: () => void;
}) {
  const api = offerApi(portal);
  const open = offerId !== null;
  const queryClient = useQueryClient();
  const detailQuery = useQuery({
    ...api.getDetail.queryOptions({ input: { id: offerId ?? 1 } }),
    enabled: open,
  });
  const actionMutation = useMutation({
    mutationFn: (action: "pause" | "deactivate") =>
      api.setAction.call({ id: offerId ?? 0, action }),
    onSuccess: async () => {
      toast.success("Offer status updated");
      await queryClient.invalidateQueries({ queryKey: api.getDetail.key() });
      await queryClient.invalidateQueries({ queryKey: api.getDashboard.key() });
    },
    onError: (error) => toast.error(error.message),
  });

  const detail = detailQuery.data as OfferDetail | undefined;
  const performance = detail?.performance;
  const minimumOrder = Number(detail?.minimumOrderAmount ?? 0);
  const closed = detail?.status === "expired";

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="flex max-h-[94vh] grid-rows-none flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-5 py-4 pr-14">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/15">
              <BarChart3 className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-lg">Offer performance</DialogTitle>
                {detail ? <OfferStatusBadge status={detail.status} /> : null}
              </div>
              <DialogDescription className="mt-0.5 text-xs">
                {detail ? `${detail.name} · ${detail.code}` : ""}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="thin-scrollbar flex-1 space-y-4 overflow-y-auto bg-background px-5 py-5">
          {detailQuery.isLoading || !detail || !performance ? (
            <div className="flex min-h-[360px] items-center justify-center">
              {detailQuery.error ? (
                <span className="text-sm text-muted-foreground">
                  {detailQuery.error.message}
                </span>
              ) : (
                <Loader2 className="size-7 animate-spin text-primary" />
              )}
            </div>
          ) : (
            <>
            <Section title="Offer details">
              <Line label="Offer Name" value={detail.name} />
              <Line label="Offer ID" value={detail.code} />
              <Line label="Template" value={detail.templateSnapshot.code} />
              <Line label="Offer Type" value={detail.typeLabel} />
              <Line label="Status" value={<OfferStatusBadge status={detail.status} />} />
            </Section>

            <Section title="Offer configuration">
              <Line label="Product" value={detail.product} />
              {minimumOrder > 0 ? (
                <Line
                  label="Minimum Order Amount"
                  value={`৳${offerMoney(minimumOrder)}`}
                />
              ) : null}
              <Line label="Offer" value={detail.discount} />
              <Line label="Start Date" value={formatDate(detail.startDate)} />
              <Line label="End Date" value={formatDate(detail.endDate)} />
              <Line
                label="Usage Per Order"
                value={String(detail.templateSnapshot.maxUsePerOrder ?? 1)}
              />
              <Line
                label="Total Usage Limit"
                value={
                  performance.usageLimit == null
                    ? "No limit"
                    : String(performance.usageLimit)
                }
              />
            </Section>

            <Section title="Performance summary">
              <Line
                label="Orders Using Offer"
                value={String(performance.ordersApplied)}
              />
              <Line
                label="Offer Sales Value"
                value={`৳${offerMoney(performance.salesGenerated)}`}
              />
              <Line
                label="Discount Given"
                value={`৳${offerMoney(performance.totalDiscount)}`}
              />
              <Line
                label="Average Order Value"
                value={`৳${offerMoney(performance.averageOrderValue)}`}
              />
            </Section>

            <Section title="Offer trend">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 font-medium">Date</th>
                    <th className="py-2 text-right font-medium">Offer Uses</th>
                    <th className="py-2 text-right font-medium">Sales Value</th>
                    <th className="py-2 text-right font-medium">Discount Given</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {performance.trend.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-muted-foreground"
                      >
                        No orders have used this offer yet
                      </td>
                    </tr>
                  ) : (
                    performance.trend.map((day) => (
                      <tr key={day.date} className="tabular-nums">
                        <td className="py-2">{trendDay(day.date)}</td>
                        <td className="py-2 text-right">{day.uses}</td>
                        <td className="py-2 text-right">৳{offerMoney(day.sales)}</td>
                        <td className="py-2 text-right">
                          ৳{offerMoney(day.benefit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Section>

            <Section title="Offer status">
              <Line label="Current Status" value={<OfferStatusBadge status={detail.status} />} />
              <Line
                label="Validity"
                value={`${formatDate(detail.startDate)} → ${formatDate(detail.endDate)}`}
              />
              <Line
                label="Remaining Usage"
                value={
                  performance.remainingUsage == null
                    ? "No limit"
                    : `${performance.remainingUsage} / ${performance.usageLimit}`
                }
              />
              <Line
                label="Remaining Days"
                value={`${performance.remainingDays} ${performance.remainingDays === 1 ? "Day" : "Days"}`}
              />
            </Section>

            </>
          )}
        </div>

        <div className="shrink-0 border-t bg-background px-5 py-3">
            <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
              <Button asChild variant="outline" disabled={!detail}>
                <Link href={`${OFFER_PORTALS[portal].basePath}/${offerId}/edit`}>
                  <Pencil className="mr-2 size-4" /> Edit Offer
                </Link>
              </Button>
              <Button
                variant="outline"
                disabled={!detail || closed || actionMutation.isPending}
                onClick={() => actionMutation.mutate("pause")}
              >
                <Pause className="mr-2 size-4" /> Pause Offer
              </Button>
              <Button
                variant="outline"
                className="text-red-700 hover:text-red-800"
                disabled={!detail || closed || actionMutation.isPending}
                onClick={() => actionMutation.mutate("deactivate")}
              >
                <XCircle className="mr-2 size-4" /> Stop Offer
              </Button>
            </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card px-5 py-4">
      <h2 className="mb-1 text-sm font-semibold">{title}</h2>
      <div className="text-sm">{children}</div>
    </section>
  );
}

/**
 * One label and value; same type for both, and no rule under the last row
 * of a section (user 2026-12-21).
 */
function Line({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-2 last:border-b-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right tabular-nums">{value}</span>
    </div>
  );
}
