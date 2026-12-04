"use client";

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CreditCard,
  FileText,
  KeyRound,
  Package,
  PackageCheck,
  Phone,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import {
  formatRetailerOrderItemQuantity,
  getRetailerOrderItemEffectiveQty,
  getRetailerOrderItemOrderedQty,
} from "@/components/features/orders/retailer-order-fulfillment";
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
import { useIsMobile } from "@/hooks/use-mobile";
import {
  useAcceptPurchaseModification,
  useCancelPurchaseOrder,
  useMarkPurchaseReceived,
  usePurchaseOrderDetail,
  useRejectPurchaseModification,
} from "@/hooks/use-shop-owner-api";
import { cn } from "@/lib/utils";
import {
  type BatchDetails,
  CancelOrderDialog,
  ReceiveOrderDialog,
} from "./purchase-order-dialogs";
import { PurchaseOrderStatusBadge } from "./purchase-order-status";

const money = (value: number) =>
  `৳${(Math.round(value * 100) / 100).toLocaleString("en-IN")}`;

const CANCELLABLE_STATUSES = [
  "pending",
  "approved",
  "confirmed",
  "ready_for_dispatch",
];

const PAYMENT_METHODS: Record<string, string> = {
  cash_on_delivery: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  bank_transfer: "Bank Transfer",
  card: "Card",
};

function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

type HandoffOtp = {
  invoiceId: number;
  invoiceNumber: string;
  label: string;
  otp: string;
};

/**
 * Purchase order details, per the client's document (2026-12): Purchase
 * Information, Product Details with totals, Note beside the Payment Summary,
 * Order Tracking, actions, then the order's invoices.
 */
export function PurchaseOrderDetailView({
  orderId,
  backHref,
}: {
  orderId: number;
  backHref: string;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const { data, isLoading, isError } = usePurchaseOrderDetail(orderId || null);
  const receiveMutation = useMarkPurchaseReceived();
  const cancelMutation = useCancelPurchaseOrder();
  const acceptEdit = useAcceptPurchaseModification();
  const rejectEdit = useRejectPurchaseModification();
  const [showReceive, setShowReceive] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [receivedItems, setReceivedItems] = useState<Record<number, number>>(
    {},
  );
  const [batchDetails, setBatchDetails] = useState<
    Record<number, BatchDetails>
  >({});

  if (isLoading) return <DetailSkeleton />;

  if (isError || !data) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <Package className="mb-3 size-10 text-muted-foreground/40" />
        <h1 className="text-base font-semibold">Order not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This purchase order does not exist or is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={backHref}>Back to purchase orders</Link>
        </Button>
      </div>
    );
  }

  const { order, purchase, delivery } = data;
  const items = (order.items ?? []) as any[];
  const handoffOtps = (delivery.handoffOtps ?? []) as HandoffOtp[];
  const payment = purchase.payment;
  const subtotal = Number(order.subtotal) || 0;
  const discount = Number(order.discount) || 0;
  const vat = Number(order.taxAmount) || 0;
  const deliveryCharge =
    (Number(order.shippingCost) || 0) +
    (Number(order.deliveryFee) || 0) +
    (Number(order.shippingFee) || 0);
  const grandTotal = Number(order.total) || 0;
  // Whatever the total holds beyond the itemised lines.
  const otherCharge = Math.max(
    0,
    Math.round(
      (grandTotal - (subtotal - discount + vat + deliveryCharge)) * 100,
    ) / 100,
  );
  const discountPercent =
    subtotal > 0 && discount > 0
      ? ` (${Math.round((discount / subtotal) * 1000) / 10}%)`
      : "";
  const isCancellable = CANCELLABLE_STATUSES.includes(order.status);
  const isReceivable = order.status === "delivered" && !order.receivedAt;
  const editPending = acceptEdit.isPending || rejectEdit.isPending;

  const openReceive = () => {
    const initial: Record<number, number> = {};
    for (const item of items) {
      initial[item.id] = item.modifiedQty ?? item.quantity;
    }
    setReceivedItems(initial);
    setBatchDetails({});
    setShowReceive(true);
  };

  const confirmReceive = () => {
    // Products with expiry tracking are received by batch.
    for (const item of items) {
      if (!item.product?.expiryEnabled) continue;
      const batch = batchDetails[item.id];
      if (!batch?.batchNo?.trim() || !batch.expiryDate) {
        toast.error(
          `${item.productName}: enter the batch number and expiry date`,
        );
        return;
      }
    }
    receiveMutation.mutate(
      {
        orderId: order.id,
        receivedItems: Object.entries(receivedItems).map(([id, quantity]) => ({
          itemId: Number(id),
          receivedQty: quantity,
          ...batchDetails[Number(id)],
        })),
      },
      { onSuccess: () => setShowReceive(false) },
    );
  };

  const confirmCancel = () => {
    cancelMutation.mutate(
      { orderId: order.id },
      {
        onSuccess: () => {
          setShowCancel(false);
          router.push(backHref);
        },
      },
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={backHref}>
            <ArrowLeft className="size-4" />
            Back
          </Link>
        </Button>
        <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
          Order <span className="font-mono">#{order.orderNumber}</span>
        </h1>
      </header>

      {purchase.awaitingEditApproval ? (
        <section className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-amber-900">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            {order.warehouseName} changed this order. Check the quantities
            below, then accept the changes or reject them to cancel the order.
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={editPending}
              onClick={() => rejectEdit.mutate({ orderId: order.id })}
            >
              <X className="size-4" />
              Reject
            </Button>
            <Button
              size="sm"
              disabled={editPending}
              onClick={() => acceptEdit.mutate({ orderId: order.id })}
            >
              <Check className="size-4" />
              Accept changes
            </Button>
          </div>
        </section>
      ) : null}

      <Panel title="Purchase Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="PO / Order Number" mono>
            {order.orderNumber}
          </Field>
          <Field label="Order Ref" mono>
            {purchase.orderRef ?? "—"}
          </Field>
          <Field label="Supplier">
            {order.warehouseName}
            {order.warehousePhone ? (
              <span className="font-mono text-muted-foreground">
                {" "}
                ({order.warehousePhone})
              </span>
            ) : null}
          </Field>
          <Field label="Source">{purchase.source}</Field>
          <Field label="Order Date">{formatDateTime(order.createdAt)}</Field>
          <Field label="Payment Account">
            <span className="inline-flex items-center gap-1">
              {PAYMENT_METHODS[order.paymentMethod ?? ""] ?? "Cash"}
              {payment.due > 0 ? (
                <AlertTriangle
                  aria-label="Payment due"
                  className="size-3.5 text-amber-600"
                />
              ) : null}
            </span>
          </Field>
          <Field label="Status">
            {purchase.stage ? (
              <PurchaseOrderStatusBadge
                status={purchase.stage}
                edited={purchase.edited}
              />
            ) : (
              <span className="capitalize text-red-700">{order.status}</span>
            )}
          </Field>
        </dl>
      </Panel>

      <Panel title="Product Details" flush>
        <Table className={isMobile ? "text-xs" : undefined}>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {isMobile ? null : <TableHead>SKU</TableHead>}
              <TableHead>Product</TableHead>
              {isMobile ? null : <TableHead>Variant</TableHead>}
              <TableHead className="text-right">Qty</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              {isMobile ? null : (
                <TableHead className="text-right">Value</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const qty = getRetailerOrderItemEffectiveQty(item);
              const ordered = getRetailerOrderItemOrderedQty(item);
              const rate =
                Number(item.modifiedUnitPrice ?? item.unitPrice) || 0;
              const sku = item.variant?.sku ?? "—";
              const variant =
                item.productSize || item.variant?.unitLabel || "—";
              return (
                <TableRow key={item.id}>
                  {isMobile ? null : (
                    <TableCell className="font-mono tabular-nums text-muted-foreground">
                      {sku}
                    </TableCell>
                  )}
                  <TableCell
                    className={isMobile ? "whitespace-normal" : "font-medium"}
                  >
                    {isMobile ? (
                      <>
                        <span className="block font-medium">
                          {item.productName}
                        </span>
                        <span className="block text-muted-foreground">
                          {variant} · <span className="font-mono">{sku}</span>
                        </span>
                      </>
                    ) : (
                      item.productName
                    )}
                  </TableCell>
                  {isMobile ? null : <TableCell>{variant}</TableCell>}
                  <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
                    {formatRetailerOrderItemQuantity(qty, item)}
                    {ordered !== qty ? (
                      <span
                        className={cn(
                          "text-muted-foreground",
                          isMobile && "block",
                        )}
                        title="Ordered quantity"
                      >
                        {" "}
                        ({ordered})
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {money(rate)}
                  </TableCell>
                  {isMobile ? null : (
                    <TableCell className="text-right font-mono tabular-nums">
                      {money(qty * rate)}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <dl className="ml-auto w-full max-w-xs space-y-1 border-t px-4 py-3 text-sm sm:border-l">
          <Amount label="Subtotal" value={subtotal} />
          <Amount label={`Discount${discountPercent}`} value={-discount} />
          <Amount label="VAT" value={vat} />
          <Amount label="Delivery Charge" value={deliveryCharge} />
          <Amount label="Other Charge" value={otherCharge} />
          <Amount label="Grand Total" value={grandTotal} total />
        </dl>
      </Panel>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Note">
          {order.customerNote || order.adminNote ? (
            <dl className="space-y-2 text-sm">
              {order.customerNote ? (
                <div>
                  <dt className="text-xs text-muted-foreground">Your note</dt>
                  <dd>{order.customerNote}</dd>
                </div>
              ) : null}
              {order.adminNote ? (
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Supplier note
                  </dt>
                  <dd>{order.adminNote}</dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">
              No notes on this order.
            </p>
          )}
        </Panel>
        <Panel title="Payment Summary">
          <dl className="space-y-1 text-sm">
            <Amount label="Total Value" value={payment.total} />
            <Amount label="Paid Amount" value={payment.paid} />
            <Amount
              label="Due Amount"
              value={payment.due}
              emphasis={payment.due > 0}
            />
            <Amount label="Return Amount" value={payment.returned} total />
          </dl>
        </Panel>
      </div>

      <Panel title="Order Tracking">
        <OrderFlowStepper
          variant="inline"
          steps={purchase.tracking}
          showTime
        />
        {handoffOtps.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
            {handoffOtps.map((handoff) => (
              <div
                key={handoff.invoiceId}
                className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
              >
                <KeyRound
                  className="size-4 text-blue-700"
                  aria-hidden="true"
                />
                <span className="text-muted-foreground">
                  {handoff.label} · {handoff.invoiceNumber}
                </span>
                <output className="font-mono text-base font-bold tracking-[0.18em] tabular-nums">
                  {handoff.otp}
                </output>
              </div>
            ))}
          </div>
        ) : null}
      </Panel>

      <section
        aria-label="Actions"
        className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap"
      >
        <Button
          variant="outline"
          disabled={purchase.invoices.length === 0}
          onClick={() =>
            document
              .getElementById("order-invoices")
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          <FileText className="size-4" />
          View Invoice
        </Button>
        {payment.due > 0 && purchase.invoices.length > 0 ? (
          <Button asChild>
            <Link href="/dashboard/finance/payable">
              <CreditCard className="size-4" />
              Payment
            </Link>
          </Button>
        ) : null}
        {isCancellable ? (
          <Button
            variant="outline"
            className="text-red-700 hover:text-red-800"
            onClick={() => setShowCancel(true)}
          >
            <XCircle className="size-4" />
            Cancel
          </Button>
        ) : null}
        {isReceivable ? (
          <Button variant="outline" onClick={openReceive}>
            <PackageCheck className="size-4" />
            Receive
          </Button>
        ) : null}
        {order.warehousePhone ? (
          <Button asChild variant="outline">
            <a href={`tel:${order.warehousePhone}`}>
              <Phone className="size-4" />
              Call Supplier
            </a>
          </Button>
        ) : null}
      </section>

      <Panel title="Order Invoice List" flush id="order-invoices">
        {purchase.invoices.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No invoices yet. The supplier invoices the order after accepting
            it.
          </p>
        ) : (
          <Table className={isMobile ? "text-xs" : undefined}>
            <TableHeader>
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Invoice ID</TableHead>
                {isMobile ? null : <TableHead>Delivery Location</TableHead>}
                <TableHead className="text-right">Items</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchase.invoices.map((invoice) => (
                <TableRow key={invoice.id}>
                  <TableCell className="font-mono font-medium tabular-nums">
                    {invoice.invoiceNumber}
                    {isMobile ? (
                      <span className="block font-sans font-normal text-muted-foreground">
                        {invoice.location}
                      </span>
                    ) : null}
                  </TableCell>
                  {isMobile ? null : <TableCell>{invoice.location}</TableCell>}
                  <TableCell className="text-right font-mono tabular-nums">
                    {invoice.items}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">
                    {money(invoice.amount)}
                  </TableCell>
                  <TableCell>
                    <PurchaseOrderStatusBadge
                      status={invoice.stage}
                      iconOnly={isMobile}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <ReceiveOrderDialog
        open={showReceive}
        onOpenChange={setShowReceive}
        items={items}
        receivedItems={receivedItems}
        setReceivedItems={setReceivedItems}
        batchDetails={batchDetails}
        setBatchDetails={setBatchDetails}
        pending={receiveMutation.isPending}
        onConfirm={confirmReceive}
      />
      <CancelOrderDialog
        open={showCancel}
        onOpenChange={setShowCancel}
        orderNumber={order.orderNumber}
        pending={cancelMutation.isPending}
        onConfirm={confirmCancel}
      />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

function Panel({
  title,
  flush,
  id,
  children,
}: {
  title: string;
  flush?: boolean;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-4 overflow-hidden rounded-lg border bg-card"
    >
      <header className="border-b bg-zinc-50/70 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </h2>
      </header>
      <div className={flush ? "flex flex-col" : "p-4"}>{children}</div>
    </section>
  );
}

function Field({
  label,
  mono,
  children,
}: {
  label: string;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn("min-w-0 font-medium", mono && "font-mono tabular-nums")}
      >
        {children}
      </dd>
    </div>
  );
}

function Amount({
  label,
  value,
  total,
  emphasis,
}: {
  label: string;
  value: number;
  total?: boolean;
  emphasis?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4",
        total && "mt-1.5 border-t pt-1.5 font-semibold",
      )}
    >
      <dt className={total ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd
        className={cn(
          "font-mono tabular-nums",
          emphasis && "font-semibold text-red-700",
        )}
      >
        {value < 0 ? `− ${money(-value)}` : money(value || 0)}
      </dd>
    </div>
  );
}
