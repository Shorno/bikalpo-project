"use client";

import { format } from "date-fns";
import { AlertTriangle, ArrowLeft, Loader2, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { ReorderButton } from "@/components/account/reorder-button";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import { BackLink } from "@/components/navigation/back-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useOrderByNumber } from "@/hooks/use-customer-api";
import {
  consumerLineDetails,
  getConsumerOrderPresentation,
  getConsumerTrackingSteps,
  isTerminalConsumerPhase,
} from "@/lib/consumer-order-presentation";
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/utils/currency";
import { client } from "@/utils/orpc";

const StaticMap = dynamic(() => import("@/components/shared/static-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-40 w-full rounded-lg" />,
});

interface OrderDetailClientProps {
  orderNumber: string;
  store?: { shopId: string; viewerId: string; backHref: string; name: string };
}

export function OrderDetailSkeleton() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6"
      role="status"
      aria-label="Loading order details"
    >
      <Skeleton className="h-5 w-28" />
      <div className="space-y-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function OrderDetailClient({
  orderNumber,
  store,
}: OrderDetailClientProps) {
  const { data, isLoading, isError, error, refetch } = useOrderByNumber(
    orderNumber,
    store,
  );
  const [reportOpen, setReportOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportType, setReportType] = useState<
    "delivery" | "payment" | "product"
  >("delivery");
  const [reportPriority, setReportPriority] = useState<
    "medium" | "high" | "critical"
  >("medium");
  const [reportDescription, setReportDescription] = useState("");
  const [reportComment, setReportComment] = useState("");

  useEffect(() => {
    if (
      isError &&
      (!store || (error as { code?: string })?.code === "NOT_FOUND")
    )
      notFound();
  }, [isError, error, store]);

  if (isLoading) return <OrderDetailSkeleton />;
  if (isError && store)
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-10">
        <p role="alert">We couldn’t load this order. Please try again.</p>
        <Button onClick={() => void refetch()}>Try again</Button>
        <Link href={store.backHref} className="ml-4 text-primary underline">
          Back to {store.name}
        </Link>
      </div>
    );
  if (!data?.order || !data.journey) return null;

  const { order, journey } = data;
  const presentation = getConsumerOrderPresentation(order, journey);
  const isPickup = journey.fulfillmentMode === "self_pickup";
  const isOver = isTerminalConsumerPhase(journey.phase);
  // The product that names the order in My Orders comes first here too.
  const items = [...order.items].sort(
    (a, b) => Number(b.totalPrice) - Number(a.totalPrice),
  );
  const canReport = [
    "confirmed",
    "preparing",
    "out_for_delivery",
    "delivered",
    "delivery_issue",
    "returned",
  ].includes(journey.phase);

  const handleSubmitComplaint = async () => {
    if (reportDescription.length < 10) {
      toast.error("Description must be at least 10 characters");
      return;
    }
    setReportLoading(true);
    try {
      await client.userComplaint.create({
        orderId: order.id,
        type: reportType,
        priority: reportPriority,
        description: reportDescription,
        userComment: reportComment || undefined,
      });
      toast.success("Your issue was submitted. Our team will investigate it.");
      setReportOpen(false);
      setReportDescription("");
      setReportComment("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to submit the issue",
      );
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-12">
      <header className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="sm" asChild>
          <BackLink href={store?.backHref ?? "/account/orders"}>
            <ArrowLeft aria-hidden="true" />
            {store ? `Back to ${store.name}` : "Back"}
          </BackLink>
        </Button>
        <h1 className="text-lg font-semibold tracking-tight">
          <span className="max-sm:hidden">Order #</span>
          {order.orderNumber}
        </h1>
        {journey.phase === "delivered" ? (
          <ReorderButton
            shopId={order.shopId}
            items={order.items}
            className="ml-auto"
          />
        ) : null}
      </header>

      {journey.delivery.otp ? (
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
                : "Tell the rider this code only after you have your order."}
            </p>
          </div>
          <p className="shrink-0 font-mono text-3xl font-bold tracking-widest">
            {journey.delivery.otp}
          </p>
        </section>
      ) : null}

      <Panel
        title="Order tracking"
        action={
          <Badge
            variant="outline"
            className={cn("rounded-md", presentation.badgeClassName)}
          >
            {presentation.label}
          </Badge>
        }
      >
        <div className="space-y-4 p-4">
          <div className="space-y-1 text-sm">
            <p>{presentation.description}</p>
            {/* What the shop wrote when it accepted or rejected the order. */}
            {order.adminNote ? (
              <p>
                <span className="text-muted-foreground">Shop's note: </span>
                {order.adminNote}
              </p>
            ) : null}
          </div>
          <OrderFlowStepper
            steps={getConsumerTrackingSteps(order, journey)}
            variant="inline"
            showTime
            splitOnMobile
          />
        </div>
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel
          title="Items"
          action={
            <span className="text-xs text-muted-foreground">
              {order.items.length} {order.items.length === 1 ? "item" : "items"}
            </span>
          }
        >
          <ul className="divide-y">
            {items.map((item) => (
              <OrderLine key={item.id} item={item} isOver={isOver} />
            ))}
          </ul>
          <dl className="space-y-2 border-t bg-muted/40 p-4 text-sm">
            {/* Every row always shows, in the client's order (2026-12-27). */}
            <PriceRow label="Subtotal" value={formatPrice(order.subtotal)} />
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
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </Panel>

        <div className="space-y-4">
          <Panel title="Order information">
            <dl className="space-y-3 p-4 text-sm">
              <InfoRow label="Order date">
                {format(new Date(order.createdAt), "d MMM yyyy, h:mm a")}
              </InfoRow>
              {journey.store ? (
                <InfoRow label="Shop" phone={journey.store.phone}>
                  {journey.store.name}
                </InfoRow>
              ) : null}
              {isPickup && journey.pickupLocation ? (
                <InfoRow label="Pick up at">
                  {journey.pickupLocation.address}
                </InfoRow>
              ) : (
                <>
                  <InfoRow label="Deliver to" phone={order.shippingPhone}>
                    {order.shippingName}
                    <span className="block font-normal text-muted-foreground">
                      {deliveryAddress(order)}
                    </span>
                  </InfoRow>
                  <DeliveryMap
                    lat={order.locationLat}
                    lng={order.locationLng}
                  />
                </>
              )}
              {journey.delivery.riderName ? (
                <InfoRow label="Rider" phone={journey.delivery.riderPhone}>
                  {journey.delivery.riderName}
                </InfoRow>
              ) : null}
              <InfoRow label="Payment">{orderPaymentLabel(order)}</InfoRow>
              {order.customerNote ? (
                <InfoRow label="Your note">{order.customerNote}</InfoRow>
              ) : null}
            </dl>
          </Panel>

          {canReport ? (
            <ReportIssueDialog
              open={reportOpen}
              onOpenChange={setReportOpen}
              orderNumber={order.orderNumber}
              loading={reportLoading}
              type={reportType}
              priority={reportPriority}
              description={reportDescription}
              comment={reportComment}
              onTypeChange={setReportType}
              onPriorityChange={setReportPriority}
              onDescriptionChange={setReportDescription}
              onCommentChange={setReportComment}
              onSubmit={handleSubmitComplaint}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Panel({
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

type OrderData = NonNullable<
  ReturnType<typeof useOrderByNumber>["data"]
>["order"];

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

/**
 * The place pinned at checkout; the whole map opens Google Maps (client
 * 2026-12-27). An order without a pin shows only its address.
 */
function DeliveryMap({ lat, lng }: { lat: string | null; lng: string | null }) {
  if (!lat || !lng) return null;
  return (
    <div>
      <dt className="sr-only">Delivery location</dt>
      {/* isolate: the map's own layers stay below the page header. */}
      <dd className="relative isolate">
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
      </dd>
    </div>
  );
}

function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function ReportIssueDialog({
  open,
  onOpenChange,
  orderNumber,
  loading,
  type,
  priority,
  description,
  comment,
  onTypeChange,
  onPriorityChange,
  onDescriptionChange,
  onCommentChange,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  loading: boolean;
  type: "delivery" | "payment" | "product";
  priority: "medium" | "high" | "critical";
  description: string;
  comment: string;
  onTypeChange: (value: "delivery" | "payment" | "product") => void;
  onPriorityChange: (value: "medium" | "high" | "critical") => void;
  onDescriptionChange: (value: string) => void;
  onCommentChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full gap-2">
          <AlertTriangle className="h-4 w-4" />
          Report an issue
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Report an issue</DialogTitle>
          <DialogDescription>
            Tell us what happened with order {orderNumber}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="complaint-type">Issue type</Label>
              <Select
                value={type}
                onValueChange={(value) => onTypeChange(value as typeof type)}
              >
                <SelectTrigger id="complaint-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="delivery">Delivery</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="product">Product</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="complaint-priority">Priority</Label>
              <Select
                value={priority}
                onValueChange={(value) =>
                  onPriorityChange(value as typeof priority)
                }
              >
                <SelectTrigger id="complaint-priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="complaint-description">What happened?</Label>
            <Textarea
              id="complaint-description"
              value={description}
              onChange={(event) => onDescriptionChange(event.target.value)}
              rows={4}
              placeholder="Describe the issue in at least 10 characters"
            />
            <p className="text-xs text-slate-500">
              {description.length}/5000 characters
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="complaint-comment">
              Additional comment (optional)
            </Label>
            <Textarea
              id="complaint-comment"
              value={comment}
              onChange={(event) => onCommentChange(event.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={onSubmit}
            disabled={loading || description.length < 10}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit
            issue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
