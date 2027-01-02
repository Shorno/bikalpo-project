"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { OrderPanel, PriceRow } from "@/components/shop/order-detail-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useAcceptOpenOrderOffer,
  type useOpenOrderStatus,
} from "@/hooks/use-customer-api";
import { consumerLineDetails } from "@/lib/consumer-order-presentation";
import { formatPrice } from "@/utils/currency";

type OpenOrderStatus = NonNullable<
  ReturnType<typeof useOpenOrderStatus>["data"]
>;
type Offer = OpenOrderStatus["offers"][number];

/** The shops' offers on an open order, lowest total first. */
export function OpenOrderOffers({ data }: { data: OpenOrderStatus }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const { stage, offers, offerCount } = data;
  const isWaiting = stage === "collecting_offers";
  const canChoose = stage === "selecting_offer";
  const deadline = isWaiting
    ? data.offerDeadline
    : canChoose
      ? data.selectionDeadline
      : null;
  if (!isWaiting && offers.length === 0) return null;
  const openOffer = offers.find((offer) => offer.offerId === openId);

  return (
    <OrderPanel
      title="Shop offers"
      action={
        deadline ? (
          <span className="text-xs text-muted-foreground">
            {isWaiting ? "Offers close in " : "Choose within "}
            <Countdown key={deadline} deadline={deadline} />
          </span>
        ) : null
      }
    >
      {isWaiting ? (
        <p className="p-4 text-sm text-muted-foreground">
          {offerCount === 0
            ? "No offers yet."
            : `${offerCount} ${offerCount === 1 ? "offer" : "offers"} so far.`}{" "}
          You can see the prices and choose a shop when the time is up.
        </p>
      ) : (
        <ul className="divide-y">
          {offers.map((offer) => (
            <li
              key={offer.offerId}
              className="flex items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0 text-sm">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                  {offer.shopName}
                  <OfferBadge
                    offer={offer}
                    // One offer has nothing to be cheaper than.
                    isLowest={
                      canChoose && offers.length > 1 && offer.isLowestTotal
                    }
                  />
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {offer.distanceKm.toFixed(1)} km away
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  Delivery {deliveryPrice(offer)}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <p className="text-base font-semibold tabular-nums">
                  {formatPrice(offer.finalTotal)}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant={canChoose ? "default" : "outline"}
                  aria-label={`${canChoose ? "Choose" : "View"} ${offer.shopName}`}
                  onClick={() => setOpenId(offer.offerId)}
                >
                  {canChoose ? "Choose" : "View"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {openOffer ? (
        <OfferDialog
          data={data}
          offer={openOffer}
          canChoose={canChoose}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </OrderPanel>
  );
}

function deliveryPrice(offer: Offer) {
  return offer.deliveryCharge === 0
    ? "Free"
    : formatPrice(offer.deliveryCharge);
}

function OfferBadge({ offer, isLowest }: { offer: Offer; isLowest: boolean }) {
  if (!offer.isWinner && !isLowest) return null;
  return (
    <Badge
      variant="outline"
      className="rounded-md border-emerald-200 bg-emerald-50 text-emerald-800"
    >
      {offer.isWinner ? "Chosen" : "Lowest price"}
    </Badge>
  );
}

/** One offer in full; choosing it places the order with that shop. */
function OfferDialog({
  data,
  offer,
  canChoose,
  onClose,
}: {
  data: OpenOrderStatus;
  offer: Offer;
  canChoose: boolean;
  onClose: () => void;
}) {
  const accept = useAcceptOpenOrderOffer();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{offer.shopName}</DialogTitle>
          <DialogDescription>
            {offer.distanceKm.toFixed(1)} km away. Cash on delivery.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-hidden rounded-lg border text-sm">
          <ul className="divide-y">
            {offer.items.map((line) => {
              const item = data.items.find(({ id }) => id === line.orderItemId);
              if (!item) return null;
              return (
                <li
                  key={line.orderItemId}
                  className="flex justify-between gap-3 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{item.productName}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {consumerLineDetails(item)}
                    </p>
                    <p className="mt-0.5 text-muted-foreground tabular-nums">
                      {formatPrice(line.retailerPrice)} × {item.quantity}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums">
                    {formatPrice(line.retailerPrice * item.quantity)}
                  </p>
                </li>
              );
            })}
          </ul>
          <dl className="space-y-2 border-t bg-muted/40 p-3">
            <PriceRow
              label="Subtotal"
              value={formatPrice(offer.itemSubtotal)}
            />
            <PriceRow
              label="Discount"
              value={
                offer.discountAmount > 0
                  ? `−${formatPrice(offer.discountAmount)}`
                  : formatPrice(0)
              }
            />
            <PriceRow label="Delivery" value={deliveryPrice(offer)} />
            {offer.otherCharge > 0 ? (
              <PriceRow
                label="Other charge"
                value={formatPrice(offer.otherCharge)}
              />
            ) : null}
            <div className="flex justify-between border-t pt-2 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPrice(offer.finalTotal)}</dd>
            </div>
          </dl>
        </div>

        {canChoose ? (
          <p className="text-sm text-muted-foreground">
            This places the order with {offer.shopName}
            {data.offers.length > 1 ? " and closes the other offers" : ""}.
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              {canChoose ? "Back" : "Close"}
            </Button>
          </DialogClose>
          {canChoose ? (
            <Button
              type="button"
              disabled={accept.isPending}
              onClick={() =>
                accept.mutate(
                  { orderId: data.orderId, offerId: offer.offerId },
                  { onSuccess: onClose },
                )
              }
            >
              {accept.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : null}
              Accept offer
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Countdown({ deadline }: { deadline: string }) {
  const left = () =>
    Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 1_000));
  const [seconds, setSeconds] = useState(left);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds(left()), 1_000);
    return () => window.clearInterval(timer);
  });
  return (
    <span className="font-semibold text-amber-700 tabular-nums">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
