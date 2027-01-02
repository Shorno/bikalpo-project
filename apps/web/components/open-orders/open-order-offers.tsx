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

/**
 * The shops' offers on an open order as they come in, lowest total first. The
 * buyer can choose one at any time (client 2027-01-02).
 */
export function OpenOrderOffers({ data }: { data: OpenOrderStatus }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const { stage, offers } = data;
  const isWaiting = stage === "collecting_offers";
  const canChoose = isWaiting || stage === "selecting_offer";
  const deadline = isWaiting
    ? data.offerDeadline
    : stage === "selecting_offer"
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
      {offers.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">
          No offers yet. They show here as soon as a shop sends one.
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
                <dl className="flex gap-4 text-right">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Your price
                    </dt>
                    <dd className="text-sm tabular-nums">
                      {formatPrice(data.referenceSubtotal)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      Shop offer
                    </dt>
                    <dd className="text-sm font-semibold tabular-nums">
                      {formatPrice(offer.finalTotal)}
                    </dd>
                  </div>
                </dl>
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

/** One offer in full; choosing it sends the order to that shop. */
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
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
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      Your price {formatPrice(line.referencePrice)}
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
              label="Your price"
              value={formatPrice(data.referenceSubtotal)}
            />
            <PriceRow
              label="Shop's subtotal"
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
            {offer.shopName} gets your order and has to accept it. The other
            offers close.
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
                  {
                    orderId: data.orderId,
                    offerId: offer.offerId,
                    expectedTotal: offer.finalTotal,
                  },
                  { onSuccess: onClose },
                )
              }
            >
              {accept.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : null}
              Select this shop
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
