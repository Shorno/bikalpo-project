"use client";

import { format } from "date-fns";
import { ArrowLeft, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ReorderButton } from "@/components/account/reorder-button";
import {
  type OrderFlowStep,
  OrderFlowStepper,
} from "@/components/features/orders/order-flow-stepper";
import { BackLink } from "@/components/navigation/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { useOrderByNumber } from "@/hooks/use-customer-api";
import type { PastOrderItem } from "@/lib/consumer-cart";
import {
  canCancelConsumerOrder,
  consumerLineDetails,
  isTerminalConsumerPhase,
} from "@/lib/consumer-order-presentation";
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";
import { CancelOrderButton } from "./cancel-order-button";
import { ReportIssueDialog } from "./report-issue-dialog";

const StaticMap = dynamic(() => import("@/components/shared/static-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-40 w-full rounded-lg" />,
});

type OrderResult = NonNullable<ReturnType<typeof useOrderByNumber>["data"]>;
type OrderData = OrderResult["order"];

/**
 * A buyer's order page. Normal and open orders both use it, so they look the
 * same (client 2026-12-27).
 */
export function OrderDetailView({
  order,
  journey,
  status,
  steps,
  backHref,
  backLabel = "Back",
  offers,
  actions,
  reorder,
  paymentReference,
  payment,
}: {
  order: OrderData;
  /** Null for an open order that no shop has yet: its prices are estimates. */
  journey: OrderResult["journey"] | null;
  status: { label: string; description: string; badgeClassName: string };
  steps: OrderFlowStep[];
  backHref: string;
  backLabel?: string;
  /** The shops' offers on an open order. */
  offers?: ReactNode;
  actions?: ReactNode;
  /** What the buyer typed when paying. */
  paymentReference?: string | null;
  /** Paying an accepted open order, under the payment method. */
  payment?: ReactNode;
  /** What Reorder buys; left out, a delivered order is bought again as is. */
  reorder?: {
    shopId: string | null;
    items: readonly PastOrderItem[];
  } | null;
}) {
  const buyAgain =
    reorder === undefined
      ? journey?.phase === "delivered"
        ? order
        : null
      : reorder;
  const isPickup = journey?.fulfillmentMode === "self_pickup";
  const isOver = journey
    ? isTerminalConsumerPhase(journey.phase)
    : order.status === "cancelled";
  // The product that names the order in My Orders comes first here too.
  const items = [...order.items].sort(
    (a, b) => Number(b.totalPrice) - Number(a.totalPrice),
  );
  const canReport =
    !!journey &&
    [
      "confirmed",
      "preparing",
      "out_for_delivery",
      "delivered",
      "delivery_issue",
      "returned",
    ].includes(journey.phase);
  const canCancel = canCancelConsumerOrder(order.status);

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-12">
      <header className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" asChild>
          <BackLink href={backHref}>
            <ArrowLeft aria-hidden="true" />
            {backLabel}
          </BackLink>
        </Button>
        <h1 className="text-lg font-semibold tracking-tight">
          <span className="max-sm:hidden">Order #</span>
          {order.orderNumber}
        </h1>
        {buyAgain ? (
          <ReorderButton
            shopId={buyAgain.shopId}
            items={buyAgain.items}
            className="ml-auto"
          />
        ) : null}
      </header>

      {journey?.delivery.otp ? (
        <section
          className="flex items-center justify-between gap-4 rounded-lg bg-blue-700 p-4 text-white sm:p-5"
          aria-labelledby="otp-heading"
        >
          <div>
            <h2 id="otp-heading" className="font-semibold">
              {isPickup ? "Pickup code" : "Delivery code"}
            </h2>
            <p className="mt-0.5 text-sm text-blue-100">
              {isPickup
                ? "Tell the shop this code only after you have your order."
                : "Tell the shop or the delivery man this code only after you have your order."}
            </p>
          </div>
          <p className="shrink-0 font-mono text-3xl font-bold tracking-widest">
            {journey.delivery.otp}
          </p>
        </section>
      ) : null}

      <OrderPanel
        title="Order tracking"
        action={
          <Badge
            variant="outline"
            className={cn("rounded-md", status.badgeClassName)}
          >
            {status.label}
          </Badge>
        }
      >
        <div className="space-y-4 p-4">
          <div className="space-y-1 text-sm">
            <p>{status.description}</p>
            {/* What the shop wrote when it accepted or rejected the order. */}
            {order.adminNote ? (
              <p>
                <span className="text-muted-foreground">Shop's note: </span>
                {order.adminNote}
              </p>
            ) : null}
          </div>
          <OrderFlowStepper
            steps={steps}
            variant="inline"
            showTime
            splitOnMobile
          />
        </div>
      </OrderPanel>

      {/* On the right: items, payment, map (client 2027-01-02). On a phone the
          two columns become one list, offers and items first. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start">
        <div className="contents lg:block lg:space-y-4">
          {offers ? <div className="max-lg:order-1">{offers}</div> : null}
          <div className="max-lg:order-4">
            <OrderPanel title="Order information">
              <dl className="space-y-3 p-4 text-sm">
                <InfoRow label="Order date">
                  {format(new Date(order.createdAt), "d MMM yyyy, h:mm a")}
                </InfoRow>
                {journey?.store ? (
                  <InfoRow label="Shop" phone={journey.store.phone}>
                    <span className="flex flex-wrap items-center gap-2">
                      {journey.store.name}
                      {journey.store.slug ? (
                        <Link
                          href={`/stores/${encodeURIComponent(journey.store.slug)}`}
                          className="font-normal text-primary hover:underline"
                        >
                          Link
                        </Link>
                      ) : null}
                    </span>
                  </InfoRow>
                ) : null}
                {isPickup && journey?.pickupLocation ? (
                  <InfoRow label="Pick up at">
                    {journey.pickupLocation.address}
                  </InfoRow>
                ) : (
                  <InfoRow label="Deliver to" phone={order.shippingPhone}>
                    {order.shippingName}
                    <span className="block font-normal text-muted-foreground">
                      {deliveryAddress(order)}
                    </span>
                  </InfoRow>
                )}
                {journey?.delivery.riderName ? (
                  <InfoRow label="Rider" phone={journey.delivery.riderPhone}>
                    {journey.delivery.riderName}
                  </InfoRow>
                ) : null}
                {order.customerNote ? (
                  <InfoRow label="Your note">{order.customerNote}</InfoRow>
                ) : null}
              </dl>
            </OrderPanel>
          </div>
          <div className="space-y-4 max-lg:order-6 empty:hidden">
            {canCancel || canReport ? (
              <div className="flex gap-2">
                {canCancel ? <CancelOrderButton orderId={order.id} /> : null}
                {canReport ? (
                  <ReportIssueDialog
                    orderId={order.id}
                    orderNumber={order.orderNumber}
                    className="flex-1"
                    label="Report"
                  />
                ) : null}
              </div>
            ) : null}
            {actions}
          </div>
        </div>

        <div className="contents lg:block lg:space-y-4">
          <div className="max-lg:order-2">
            <OrderPanel
              title="Items"
              action={
                <span className="text-xs text-muted-foreground">
                  {order.items.length}{" "}
                  {order.items.length === 1 ? "item" : "items"}
                </span>
              }
            >
              <ul className="divide-y">
                {items.map((item) => (
                  <OrderLine key={item.id} item={item} isOver={isOver} />
                ))}
              </ul>
              {journey ? (
                <dl className="space-y-2 border-t bg-muted/40 p-4 text-sm">
                  {/* Every row always shows, in the client's order (2026-12-27). */}
                  <PriceRow
                    label="Subtotal"
                    value={formatPrice(order.subtotal)}
                  />
                  <PriceRow
                    label="Discount"
                    value={
                      Number(order.discount) > 0
                        ? `−${formatPrice(order.discount)}`
                        : formatPrice(0)
                    }
                  />
                  <PriceRow label="VAT" value={formatPrice(order.taxAmount)} />
                  <PriceRow
                    label={isPickup ? "Pickup charge" : "Delivery"}
                    value={
                      Number(order.shippingCost) === 0
                        ? "Free"
                        : formatPrice(order.shippingCost)
                    }
                  />
                  <PriceRow
                    label="Other charge"
                    value={formatPrice(order.otherCharge)}
                  />
                  <div className="flex justify-between border-t pt-2 text-base font-semibold">
                    <dt>Grand Total</dt>
                    <dd className="tabular-nums">{formatPrice(order.total)}</dd>
                  </div>
                </dl>
              ) : (
                <dl className="border-t bg-muted/40 p-4 text-sm">
                  <div className="flex justify-between text-base font-semibold">
                    <dt>Estimated price</dt>
                    <dd className="tabular-nums">
                      {formatPrice(order.subtotal)}
                    </dd>
                  </div>
                </dl>
              )}
            </OrderPanel>
          </div>
          {/* Nothing is paid before a shop is chosen. */}
          {journey ? (
            <div className="max-lg:order-3">
              <OrderPanel title="Payment">
                <div className="space-y-3 p-4">
                  <p className="text-sm font-medium break-words">
                    {orderPaymentLabel(order, paymentReference)}
                  </p>
                  {payment}
                </div>
              </OrderPanel>
            </div>
          ) : null}
          {!isPickup && order.locationLat && order.locationLng ? (
            <div className="max-lg:order-5">
              <OrderPanel title="Map location">
                <div className="p-4">
                  <DeliveryMap
                    lat={order.locationLat}
                    lng={order.locationLng}
                  />
                </div>
              </OrderPanel>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function OrderPanel({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-lg border bg-card">
      <header className="flex min-h-11 items-center justify-between gap-3 border-b bg-muted/40 px-4 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

/** "Flat 5B, Section 11, Mirpur, Dhaka": the area and city only once. */
function deliveryAddress(order: OrderData) {
  const parts = [order.shippingAddress];
  for (const part of [order.shippingArea, order.shippingCity]) {
    if (part && !order.shippingAddress.includes(part)) parts.push(part);
  }
  return [parts.join(", "), order.shippingPostalCode]
    .filter(Boolean)
    .join(" - ");
}

function OrderLine({
  item,
  isOver,
}: {
  item: OrderData["items"][number];
  /** Delivered, cancelled or returned: nothing left to hand over. */
  isOver: boolean;
}) {
  const quantity = item.modifiedQty ?? item.quantity;
  const empties = item.expectedEmptyPackQty;
  return (
    <li className="flex gap-3 p-4">
      <div className="relative size-14 shrink-0 overflow-hidden rounded-md border bg-muted sm:size-16">
        <Image
          src={item.productImage || "/placeholder-image.svg"}
          alt=""
          fill
          sizes="64px"
          className="object-cover"
        />
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex justify-between gap-3">
          <p className="font-medium">{item.productName}</p>
          <p className="shrink-0 font-semibold tabular-nums">
            {formatPrice(item.totalPrice)}
          </p>
        </div>
        <p className="mt-0.5 text-muted-foreground">
          {consumerLineDetails(item)}
        </p>
        <p className="mt-0.5 text-muted-foreground tabular-nums">
          {formatPrice(item.unitPrice)} × {quantity}
        </p>
        {/* The shop accepted less than was ordered. */}
        {quantity !== item.quantity ? (
          <p className="mt-1 text-xs font-medium text-amber-700">
            {quantity === 0
              ? `Not available (you ordered ${item.quantity})`
              : `You ordered ${item.quantity}`}
          </p>
        ) : null}
        {empties > 0 && !isOver ? (
          <p className="mt-1 text-xs font-medium text-blue-700">
            Give back {empties} empty {empties === 1 ? "cylinder" : "cylinders"}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function InfoRow({
  label,
  phone,
  children,
}: {
  label: string;
  phone?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium break-words">
        {children}
        {phone ? (
          <a
            href={`tel:${phone}`}
            className="block w-fit font-normal text-primary hover:underline"
          >
            {phone}
          </a>
        ) : null}
      </dd>
    </div>
  );
}

/** The place pinned at checkout; the whole map opens Google Maps. */
function DeliveryMap({ lat, lng }: { lat: string; lng: string }) {
  // isolate: the map's own layers stay below the page header.
  return (
      <div className="relative isolate">
        <StaticMap lat={lat} lng={lng} zoom={15} height="10rem" />
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 z-[1000] flex items-end rounded-lg p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1.5 text-xs font-medium">
            <MapPin className="size-3.5" aria-hidden="true" />
            Open in Google Maps
          </span>
        </a>
      </div>
  );
}

export function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
