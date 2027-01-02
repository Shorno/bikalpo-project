"use client";

import type { OfferTotals } from "@bikalpo-project/api/services/open-order-domain";
import { Clock, Loader2, MapPin } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  type useOpenOrderPool,
  useSubmitOffer,
  useWithdrawOpenOrder,
} from "@/hooks/use-shop-owner-api";
import {
  customerTotals,
  draftTotals,
  type OfferDraft,
  offerCharges,
} from "@/lib/seller-offer";
import { cn } from "@/lib/utils";
import {
  activeOfferStatus,
  type SellerOfferStatus,
  SellerOfferStatusBadge,
} from "./seller-offer-status";

export type SellerOffer = NonNullable<
  ReturnType<typeof useOpenOrderPool>["data"]
>["pool"][number];

const amount = (value: number) =>
  value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Seconds left until a deadline, counted every second. */
function useSecondsLeft(deadline: string | null) {
  const left = () =>
    deadline
      ? Math.max(
          0,
          Math.ceil((new Date(deadline).getTime() - Date.now()) / 1_000),
        )
      : 0;
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((count) => count + 1), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  return left();
}

/**
 * One open-order request over the whole screen (client 2027-01-02): what the
 * customer asks for and its totals on the left, the seller's offer on the
 * right. On a phone both are one column and the amounts are typed in the
 * totals. Once the time is up the offer can only be withdrawn. Sending the
 * offer does not close the screen: the seller's cross does.
 */
export function SellerOfferDialog({
  offer,
  outcome,
  canSubmit,
  canWithdraw,
  next,
  onClose,
}: {
  offer: SellerOffer;
  /** How a past offer ended; left out while the request is active. */
  outcome?: SellerOfferStatus;
  canSubmit: boolean;
  canWithdraw: boolean;
  /** Another request that came in behind this screen. */
  next?: { orderNumber: string; open: () => void };
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const submit = useSubmitOffer();
  const withdraw = useWithdrawOpenOrder();
  const secondsToOffer = useSecondsLeft(offer.offerDeadline);
  const secondsToChoose = useSecondsLeft(offer.selectionDeadline);
  const [draft, setDraft] = useState<OfferDraft>({
    discountType: offer.discountType ?? "fixed",
    discountValue: offer.discountValue ? String(offer.discountValue) : "",
    deliveryCharge: offer.deliveryCharge ? String(offer.deliveryCharge) : "",
    otherCharge: offer.otherCharge ? String(offer.otherCharge) : "",
  });

  const timeIsUp = Boolean(offer.priceFrozenAt) || secondsToOffer === 0;
  const editable = !outcome && !timeIsUp && canSubmit;
  const sent = offer.itemSubtotal !== null && offer.finalTotal !== null;
  const live = draftTotals(offer.items, draft);
  const totals: OfferTotals | null = editable
    ? live.totals
    : sent
      ? {
          itemSubtotal: offer.itemSubtotal ?? 0,
          discountAmount: offer.discountAmount,
          deliveryCharge: offer.deliveryCharge,
          otherCharge: offer.otherCharge,
          finalTotal: offer.finalTotal ?? 0,
        }
      : null;
  const customer = customerTotals(offer.items);
  const exchangeStopped = offer.items.some((item) => !item.selectionValid);
  const problem = !editable
    ? null
    : exchangeStopped
      ? "Exchange is turned off for one of these products, so no offer can be sent."
      : live.problem;
  const submitted = offer.status === "submitted";
  const busy = submit.isPending || withdraw.isPending;
  const change = (next: Partial<OfferDraft>) =>
    setDraft((current) => ({ ...current, ...next }));

  const fields = { draft, change, id: offer.bidId };
  const difference = totals ? customer.finalTotal - totals.finalTotal : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
        // Opening must not bring up the phone's keyboard.
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3 pr-12 md:px-6 md:pr-16">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <DialogTitle className="tabular-nums">
                {offer.orderNumber}
              </DialogTitle>
              <SellerOfferStatusBadge
                status={outcome ?? activeOfferStatus(offer, timeIsUp)}
              />
            </div>
            <DialogDescription className="flex items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
              {offer.customerArea || "Customer"}
              <span className="tabular-nums">
                {offer.distanceKm.toFixed(2)} km away
              </span>
            </DialogDescription>
          </div>
          {outcome ? null : (
            <TimeBox
              label={timeIsUp ? "Customer chooses within" : "Submit before"}
              seconds={timeIsUp ? secondsToChoose : secondsToOffer}
            />
          )}
        </header>

        {next ? (
          <div
            role="status"
            className="flex shrink-0 items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 md:px-6"
          >
            <p>
              New open order{" "}
              <span className="font-medium tabular-nums whitespace-nowrap">
                {next.orderNumber}
              </span>
            </p>
            <Button size="sm" variant="outline" onClick={next.open}>
              Open
            </Button>
          </div>
        ) : null}

        <div className="min-h-0 flex-1 max-md:overflow-y-auto md:grid md:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
          <section
            aria-label="Items request"
            className="flex flex-col md:min-h-0 md:border-r"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 md:px-6">
              <h2 className="text-sm font-semibold">Items request</h2>
              {editable ? (
                <Badge variant="outline" className="rounded-md">
                  Store prices live
                </Badge>
              ) : null}
            </div>
            <ul className="space-y-3 p-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-6">
              {offer.items.map((item) => (
                <RequestedItem key={item.id} item={item} />
              ))}
            </ul>
            {isMobile ? null : (
              <TotalsList
                totals={customer}
                className="shrink-0 border-t bg-muted/40 px-6 py-4"
              />
            )}
          </section>

          {isMobile ? (
            <section
              aria-label="Offer apply"
              className="border-t bg-muted/40 p-4"
            >
              <h2 className="text-sm font-semibold">
                {editable ? "Offer apply" : "Your offer"}
              </h2>
              {totals ? (
                <div className="mt-3 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-4">
                  <Difference value={difference} stacked />
                  <TotalsList
                    totals={totals}
                    fields={editable ? fields : undefined}
                  />
                </div>
              ) : (
                <NoOffer />
              )}
            </section>
          ) : (
            <section aria-label="Your offer" className="flex min-h-0 flex-col">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 md:px-6">
                <h2 className="text-sm font-semibold">
                  {editable ? "Submit offer" : "Your offer"}
                </h2>
                {editable ? <OfferFields {...fields} /> : null}
                {totals ? null : <NoOffer />}
              </div>
              {totals ? (
                <>
                  <div className="shrink-0 px-6 pb-4">
                    <Difference value={difference} />
                  </div>
                  <TotalsList
                    totals={totals}
                    className="shrink-0 border-t bg-muted/40 px-6 py-4"
                  />
                </>
              ) : null}
            </section>
          )}
        </div>

        {outcome ? null : (
          <footer className="shrink-0 border-t px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {problem ? (
              <p
                role="alert"
                className="mb-3 text-center text-sm text-destructive"
              >
                {problem}
              </p>
            ) : null}
            <div className="mx-auto flex max-w-md gap-3">
              <Button
                variant="outline"
                className="h-11 flex-1"
                disabled={!submitted || !canWithdraw || busy}
                onClick={() =>
                  withdraw.mutate(
                    { bidId: offer.bidId },
                    { onSuccess: onClose },
                  )
                }
              >
                {withdraw.isPending ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : null}
                Withdraw
              </Button>
              {editable ? (
                <Button
                  className="h-11 flex-1"
                  disabled={busy || problem !== null}
                  onClick={() =>
                    submit.mutate({
                      bidId: offer.bidId,
                      ...offerCharges(draft),
                    })
                  }
                >
                  {submit.isPending ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : null}
                  {submitted ? "Update" : "Submit"}
                </Button>
              ) : null}
            </div>
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}

function TimeBox({ label, seconds }: { label: string; seconds: number }) {
  return (
    <div className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-900">
      <p className="text-xs max-md:max-w-24">{label}</p>
      <p className="flex items-center justify-between gap-4 text-base font-semibold tabular-nums">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        <Clock className="size-4" aria-hidden="true" />
      </p>
    </div>
  );
}

/** Store price, then platform price; on a phone the platform's is on top. */
function RequestedItem({ item }: { item: SellerOffer["items"][number] }) {
  return (
    <li className="flex gap-3 rounded-lg border p-3">
      <div className="relative size-14 shrink-0 overflow-hidden rounded-md border bg-muted">
        <Image
          src={item.productImage || "/placeholder-image.svg"}
          alt=""
          fill
          sizes="56px"
          className="object-contain p-1"
        />
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">{item.productName}</p>
        <p className="mt-0.5 text-muted-foreground">
          {item.productSize} · Qty {item.quantity}
          {item.cylinderSaleMode === "exchange" ? " · Exchange" : ""}
        </p>
        <p className="mt-0.5 text-muted-foreground tabular-nums">
          {item.productCode ?? "No ID"} -{" "}
          <span
            className={cn(
              "font-medium",
              item.stock < item.quantity
                ? "text-destructive"
                : "text-foreground",
            )}
          >
            <span className="sr-only">In stock: </span>
            {item.stock}
          </span>
        </p>
      </div>
      <dl className="flex shrink-0 gap-x-6 gap-y-2 text-right text-sm max-md:flex-col-reverse max-md:justify-end">
        <ItemPrice label="Store" value={item.retailerPrice} />
        <ItemPrice label="Platform" value={item.referencePrice} strong />
      </dl>
    </li>
  );
}

function ItemPrice({
  label,
  value,
  strong,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="md:min-w-20">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("tabular-nums", strong && "font-semibold")}>
        {amount(value)}
      </dd>
    </div>
  );
}

function NoOffer() {
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      You did not send an offer.
    </p>
  );
}

/** How much less the customer pays than the platform's total. */
function Difference({
  value,
  stacked = false,
}: {
  value: number | null;
  stacked?: boolean;
}) {
  if (value === null) return null;
  return (
    <div
      className={cn(
        "text-sm",
        !stacked && "flex items-center justify-between gap-4",
      )}
    >
      <p className="text-muted-foreground">Difference</p>
      <p
        className={cn(
          "rounded-lg border bg-background px-2 py-2 text-center font-semibold tabular-nums",
          stacked ? "mt-1" : "min-w-36",
        )}
      >
        {amount(value)}
      </p>
    </div>
  );
}

type Fields = {
  draft: OfferDraft;
  change: (next: Partial<OfferDraft>) => void;
  id: number;
};

function DiscountType({
  draft,
  change,
  id,
  className,
}: Fields & { className?: string }) {
  return (
    <Select
      value={draft.discountType}
      onValueChange={(value) =>
        change({ discountType: value as OfferDraft["discountType"] })
      }
    >
      <SelectTrigger
        id={`discount-type-${id}`}
        aria-label="Discount type"
        className={className}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" surface="plain">
        <SelectItem value="fixed">Fixed</SelectItem>
        <SelectItem value="percentage">%</SelectItem>
      </SelectContent>
    </Select>
  );
}

function AmountInput({
  name,
  label,
  draft,
  change,
  id,
  className,
}: Fields & {
  name: "discountValue" | "deliveryCharge" | "otherCharge";
  /** Said aloud when the box has no visible label of its own. */
  label?: string;
  className?: string;
}) {
  return (
    <Input
      id={`${name}-${id}`}
      aria-label={label}
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      placeholder="0"
      value={draft[name]}
      onChange={(event) => change({ [name]: event.target.value })}
      className={className}
    />
  );
}

/** The seller's boxes on a computer. */
function OfferFields(fields: Fields) {
  const { id } = fields;
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="space-y-1.5">
        <Label htmlFor={`discount-type-${id}`}>Discount type</Label>
        <DiscountType {...fields} className="w-full" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`discountValue-${id}`}>Amount</Label>
        <AmountInput {...fields} name="discountValue" />
      </div>
      <div className="col-span-2 space-y-1.5">
        <Label htmlFor={`deliveryCharge-${id}`}>Delivery charge</Label>
        <AmountInput {...fields} name="deliveryCharge" />
      </div>
      <div className="col-span-2 space-y-1.5">
        <Label htmlFor={`otherCharge-${id}`}>Other charges</Label>
        <AmountInput {...fields} name="otherCharge" />
      </div>
    </div>
  );
}

/** Sub-total to Total; with `fields` the amounts are typed in their rows. */
function TotalsList({
  totals,
  fields,
  className,
}: {
  totals: OfferTotals;
  fields?: Fields;
  className?: string;
}) {
  const box = "h-9 w-20 text-right";
  return (
    <dl className={cn("space-y-1.5 text-sm", className)}>
      <TotalRow label="Sub-total">{amount(totals.itemSubtotal)}</TotalRow>
      <TotalRow label="Discount">
        {fields ? (
          <span className="flex justify-end gap-1.5">
            <DiscountType {...fields} className="h-9 w-auto gap-1 px-2" />
            <AmountInput
              {...fields}
              name="discountValue"
              label="Discount amount"
              className="h-9 w-18 text-right"
            />
          </span>
        ) : (
          amount(totals.discountAmount)
        )}
      </TotalRow>
      <TotalRow label="VAT">{amount(0)}</TotalRow>
      <TotalRow label="Delivery">
        {fields ? (
          <AmountInput
            {...fields}
            name="deliveryCharge"
            label="Delivery charge"
            className={box}
          />
        ) : (
          amount(totals.deliveryCharge)
        )}
      </TotalRow>
      <TotalRow label="Other charges">
        {fields ? (
          <AmountInput
            {...fields}
            name="otherCharge"
            label="Other charges"
            className={box}
          />
        ) : (
          amount(totals.otherCharge)
        )}
      </TotalRow>
      <TotalRow label="Total" strong>
        {amount(totals.finalTotal)}
      </TotalRow>
    </dl>
  );
}

function TotalRow({
  label,
  strong,
  children,
}: {
  label: string;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        strong && "border-t pt-2 text-base font-semibold",
      )}
    >
      <dt className={cn(!strong && "text-muted-foreground")}>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}
