"use client";

import {
  computeOrderCharges,
  type OrderChargeEntries,
  orderChargeRateLabel,
} from "@bikalpo-project/api/lib/order-charges";
import {
  type DeliveryCostLine,
  deliveryFeeForApproved,
} from "@bikalpo-project/api/services/product-delivery-cost-rule";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Package,
  Phone,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  formatRetailerOrderItemQuantity,
  type RetailerOrderItemFulfillmentLike,
} from "@/components/features/orders/retailer-order-fulfillment";
import {
  ACTION_BUTTON,
  Amount,
  Field,
  Panel,
  SUMMARY_GRID,
} from "@/components/features/purchases/purchase-order-detail-view";
import { PurchaseOrderStatusBadge } from "@/components/features/purchases/purchase-order-status";
import { BackLink } from "@/components/navigation/back-link";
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
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { cn } from "@/lib/utils";
import type { orpc } from "@/utils/orpc";
import { OrderChargesEditor } from "./order-charges-editor";

const NO_CHARGES: OrderChargeEntries = {
  discount: { mode: "amount", value: 0 },
  vat: { mode: "amount", value: 0 },
  delivery: { mode: "amount", value: 0 },
  other: { mode: "amount", value: 0 },
};

const toNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: number) =>
  `৳${(Math.round(value * 100) / 100).toLocaleString("en-IN")}`;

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

const rateLabel = (rate?: number) => {
  const percent = orderChargeRateLabel(rate);
  return percent ? ` (${percent})` : "";
};

/** Status, payment and invoices; both portals' orders carry the same. */
type OrderPurchase = Awaited<
  ReturnType<typeof orpc.warehouse.getOrderDetail.call>
>["purchase"];

type Item = RetailerOrderItemFulfillmentLike & {
  id: number;
  productName: string;
  productCode?: string | null;
  /** "New" or "Exchange"; null when the product has no Type. */
  saleType?: string | null;
  variantSize?: string | null;
  quantity: number;
  approvedQty?: number | null;
  unitPrice: string | number;
  modifiedUnitPrice?: string | number | null;
  stock?: { availableQty: string | number | null } | null;
  /** What the product says one unit costs to deliver. */
  deliveryRate?: Omit<DeliveryCostLine, "quantity"> | null;
};

export type OwnerOrder = {
  id: number;
  orderNumber: string;
  status: string;
  createdAt: string | Date;
  customerName?: string | null;
  customerPhone?: string | null;
  customerNote?: string | null;
  adminNote?: string | null;
  paymentMethod?: string | null;
  paymentPlan?: string | null;
  chargeRates?: Partial<
    Record<"discount" | "vat" | "delivery" | "other", number>
  > | null;
  /** The discount, VAT, delivery and other charge the order carries. */
  chargeEntries?: OrderChargeEntries | null;
  /** The part of the delivery charge that came from the products. */
  deliveryFee?: string | number | null;
  items: Item[];
};

export type OrderAcceptance = {
  approvalNote?: string;
  charges: OrderChargeEntries;
  items: Array<{ itemId: number; approvedQty: number }>;
};

type Fact = { label: string; value: ReactNode };

/**
 * An order a seller received, one layout for a retailer's order to the
 * wholesaler and a consumer's order to the retailer (client 2026-12-23), like
 * the Purchase Order detail (client review 2026-12-12): Order Information,
 * the items with the totals and the note, the Payment Summary, actions, then
 * the invoice list once an invoice exists. While a wholesaler's order is pending the seller types
 * the approved quantities and the charges, then accepts or rejects it. A
 * consumer's order to a retailer is accepted or rejected as placed.
 */
export function OwnerOrderDetail({
  listHref,
  order,
  purchase,
  facts,
  notice,
  reviewing = false,
  onAccept,
  onReject,
  allowReviewEdits = true,
  waiveDelivery = false,
  beforePayment,
  besidePayment,
  actions,
  invoiceAction,
  moreActions,
  summaries = true,
}: {
  listHref: string;
  order: OwnerOrder;
  purchase: OrderPurchase;
  /** What only this portal shows beside the order number and the customer. */
  facts: [Fact, Fact];
  notice?: ReactNode;
  reviewing?: boolean;
  /** Left out when the person may not accept; the order is then read-only. */
  onAccept?: (acceptance: OrderAcceptance) => void;
  onReject?: (approvalNote?: string) => void;
  /**
   * Wholesalers may change quantities and charges while reviewing. A
   * consumer's order to a retailer stays as placed: accept or reject only.
   */
  allowReviewEdits?: boolean;
  /** The invoice being made is a self pickup: no delivery charge. */
  waiveDelivery?: boolean;
  beforePayment?: ReactNode;
  besidePayment?: ReactNode;
  /** The next step, before Invoice and Call. */
  actions?: ReactNode;
  /** Takes the place of the Invoice button; null leaves it out. */
  invoiceAction?: ReactNode;
  /** After Call. */
  moreActions?: ReactNode;
  /**
   * The Payment Summary and the Order Invoice List. A retailer's order page
   * has neither (client 2027-01-02).
   */
  summaries?: boolean;
}) {
  const isMobile = useIsMobile();
  // Only what the seller typed; an empty cell shows the blurred stock hint.
  const [typedQty, setTypedQty] = useState<Record<number, number>>({});
  const [approvalNote, setApprovalNote] = useState("");
  // The charge form starts from what the order already carries.
  const serverChargeEntries = order.chargeEntries;
  const [typedCharges, setTypedCharges] = useState<OrderChargeEntries>(
    serverChargeEntries ?? NO_CHARGES,
  );
  // Until the seller types a delivery charge, it follows the quantities.
  const [deliveryTyped, setDeliveryTyped] = useState(false);
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);

  useEffect(() => {
    if (!serverChargeEntries) return;
    setTypedCharges(serverChargeEntries);
    setDeliveryTyped(false);
  }, [serverChargeEntries]);

  const isPending = order.status === "pending";
  const canReview = isPending && !!onAccept;
  const canEdit = canReview && allowReviewEdits;

  /** The quantity a line is approved for: typed, saved, else requested. */
  const approvedFor = (item: Item) =>
    canEdit
      ? (typedQty[item.id] ?? item.quantity)
      : (item.approvedQty ?? item.quantity);

  const chargeEntries = useMemo<OrderChargeEntries>(() => {
    const carried = serverChargeEntries?.delivery;
    if (!canEdit || deliveryTyped || carried?.mode !== "amount") {
      return typedCharges;
    }
    const fee = toNumber(order.deliveryFee);
    const approvedFee = deliveryFeeForApproved(
      fee,
      order.items.map((item) => ({
        ...(item.deliveryRate ?? { cost: null }),
        quantity: item.quantity,
        approvedQty: typedQty[item.id] ?? item.quantity,
      })),
    );
    return {
      ...typedCharges,
      delivery: {
        mode: "amount",
        value: Math.max(0, carried.value - fee + approvedFee),
      },
    };
  }, [
    serverChargeEntries,
    canEdit,
    deliveryTyped,
    typedCharges,
    order.deliveryFee,
    order.items,
    typedQty,
  ]);

  const pricing = useMemo(() => {
    const subtotal =
      Math.round(
        order.items.reduce((sum, item) => {
          const qty = canEdit
            ? (typedQty[item.id] ?? item.quantity)
            : (item.approvedQty ?? item.quantity);
          return sum + qty * toNumber(item.modifiedUnitPrice ?? item.unitPrice);
        }, 0) * 100,
      ) / 100;
    const entries = waiveDelivery
      ? { ...chargeEntries, delivery: NO_CHARGES.delivery }
      : chargeEntries;
    return { subtotal, charges: computeOrderCharges(subtotal, entries) };
  }, [order.items, canEdit, typedQty, chargeEntries, waiveDelivery]);

  const charges = pricing.charges;
  const payment = waiveDelivery
    ? {
        ...purchase.payment,
        total: charges.total,
        due: Math.max(
          0,
          charges.total - purchase.payment.paid - purchase.payment.returned,
        ),
      }
    : purchase.payment;
  const changedItems = order.items.filter(
    (item) => approvedFor(item) !== item.quantity,
  );
  // The charge editor needs room for its one-line rows while pending.
  const summaryGrid = canEdit
    ? "md:grid-cols-[minmax(0,1fr)_26rem]"
    : SUMMARY_GRID;
  const note = approvalNote.trim() || undefined;

  /** The requested quantity, in brackets after the approved one. */
  const requested = (item: Item) => (
    <span className="tabular-nums text-muted-foreground" title="Requested">
      ({item.quantity})
    </span>
  );

  /**
   * One Qty column (client 2026-12-17): approved first, the requested
   * quantity in brackets on its right. Pending: the approval box, then
   * (requested). Accepted: "approved (requested)" when they differ.
   */
  const qtyCell = (item: Item) => {
    if (!canEdit) {
      const qty = approvedFor(item);
      return (
        <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
          <span
            className={cn(
              "tabular-nums",
              qty < item.quantity && "font-semibold text-orange-600",
            )}
          >
            {qty}
          </span>
          {qty !== item.quantity ? requested(item) : null}
        </span>
      );
    }
    const typed = typedQty[item.id];
    const stock = toNumber(item.stock?.availableQty);
    return (
      <span className="inline-flex items-center justify-end gap-1 whitespace-nowrap">
        {/* Until the seller types, the box shows the current stock as muted
            text: a guide, not an approved number (client 2026-12-12). */}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={item.quantity}
          value={typed ?? ""}
          placeholder={stock.toLocaleString("en-IN")}
          disabled={reviewing}
          aria-label={`Approved quantity for ${item.productName}, ${stock} in stock`}
          title={`${stock} in stock. Leave empty to approve the requested quantity.`}
          onChange={(event) => {
            const raw = event.target.value;
            setTypedQty((current) => {
              const next = { ...current };
              if (raw === "") delete next[item.id];
              else
                next[item.id] = Math.min(
                  item.quantity,
                  Math.max(0, Math.floor(Number(raw))),
                );
              return next;
            });
          }}
          className={cn(
            "h-8 rounded-md border bg-background px-2 text-right text-sm tabular-nums outline-none transition-colors [appearance:textfield] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
            isMobile ? "w-14" : "w-20",
            stock < item.quantity
              ? "placeholder:text-red-400"
              : "placeholder:text-muted-foreground/70",
          )}
        />
        {requested(item)}
      </span>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <BackLink href={listHref}>
            <ArrowLeft className="size-4" />
            Back
          </BackLink>
        </Button>
        <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
          Order #{order.orderNumber}
        </h1>
      </header>

      {notice}

      <Panel title="Order Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="Order Number" mono>
            {order.orderNumber}
          </Field>
          <Field label={facts[0].label} mono>
            {facts[0].value}
          </Field>
          <Field label="Customer">
            {order.customerName || "—"}
            {order.customerPhone ? (
              <span className="text-muted-foreground">
                {" "}
                ({order.customerPhone})
              </span>
            ) : null}
          </Field>
          <Field label={facts[1].label}>{facts[1].value}</Field>
          <Field label="Order Date">{formatDateTime(order.createdAt)}</Field>
          <Field label="Payment Account">
            {orderPaymentLabel(order)}
            {purchase.payment.reference ? (
              <span className="text-muted-foreground">
                {" "}
                (Ref: {purchase.payment.reference})
              </span>
            ) : null}
          </Field>
          <Field label="Status">
            {purchase.stage ? (
              <PurchaseOrderStatusBadge
                status={purchase.stage}
                edited={purchase.edited}
                partial={purchase.partial}
              />
            ) : (
              // Its invoice was taken back whole; it never was rejected.
              <PurchaseOrderStatusBadge status="returned" />
            )}
          </Field>
        </dl>
      </Panel>

      <Panel title="Item Breakdown" flush>
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[48%]" />
              <col className="w-[20%]" />
              <col className="w-[32%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            {/* Phone: Product | Variant | Rate, as the Purchase Order
                detail; the quantity sits under the rate. */}
            {isMobile ? (
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product</TableHead>
                <TableHead>Variant</TableHead>
                <TableHead className="text-right">Rate</TableHead>
              </TableRow>
            ) : (
              <TableRow className="bg-muted/40 hover:bg-muted/40">
                <TableHead>Product ID</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>Variant</TableHead>
                {/* Approved (requested) in one column; no Value column
                    (client 2026-12-17). */}
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Rate</TableHead>
              </TableRow>
            )}
          </TableHeader>
          <TableBody>
            {order.items.map((item) => {
              const price = toNumber(item.modifiedUnitPrice ?? item.unitPrice);
              // "Product Name - New/Exchange" in place of the brand (client).
              const name = (
                <>
                  {item.productName}
                  {item.saleType ? (
                    <span className="text-muted-foreground">
                      {" "}
                      - {item.saleType}
                    </span>
                  ) : null}
                </>
              );
              if (isMobile) {
                // Phone: the Purchase Order detail's layout (client
                // 2026-12-17). "Product - Type" with the Product Code under
                // it, the size as Variant, then the rate with "× qty" under.
                const qty = approvedFor(item);
                return (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal align-top">
                      <span className="block font-medium">
                        {item.productName}
                        {item.saleType ? ` - ${item.saleType}` : ""}
                      </span>
                      <span className="block tabular-nums text-muted-foreground">
                        {item.productCode ?? "—"}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      {item.variantSize ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-normal text-right align-top tabular-nums">
                      <span className="block">{money(price)}</span>
                      {canEdit ? (
                        <span className="mt-1 flex items-center justify-end gap-1 text-muted-foreground">
                          ×{qtyCell(item)}
                        </span>
                      ) : (
                        <span className="block text-muted-foreground">
                          ×{" "}
                          <span
                            className={cn(
                              qty < item.quantity &&
                                "font-semibold text-orange-600",
                            )}
                          >
                            {formatRetailerOrderItemQuantity(qty, item)}
                          </span>
                          {qty !== item.quantity ? (
                            <span title="Requested"> ({item.quantity})</span>
                          ) : null}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              }
              return (
                <TableRow key={item.id}>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {item.productCode ?? "—"}
                  </TableCell>
                  <TableCell className="font-medium">{name}</TableCell>
                  <TableCell>{item.variantSize ?? "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-right">
                    {qtyCell(item)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(price)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {changedItems.length > 0 ? (
          <ul className="space-y-1 border-t bg-amber-50/60 px-4 py-2.5 text-sm text-amber-900">
            {changedItems.map((item) => {
              const diff = approvedFor(item) - item.quantity;
              return (
                <li key={item.id} className="flex items-center gap-2">
                  <AlertCircle className="size-3.5 shrink-0 text-amber-600" />
                  {item.productName}: {diff > 0 ? "+" : ""}
                  {diff}
                </li>
              );
            })}
          </ul>
        ) : null}

        {/* The note beside Subtotal → Grand Total, as on the PO detail. */}
        <div className={cn("grid border-t", summaryGrid)}>
          <dl className="space-y-1 px-4 py-3 text-sm">
            <Amount label="Subtotal" value={pricing.subtotal} />
            {canEdit ? (
              <OrderChargesEditor
                entries={chargeEntries}
                amounts={charges}
                disabled={reviewing}
                onChange={(next) => {
                  // The editor replaces only the charge that was typed.
                  if (next.delivery !== chargeEntries.delivery) {
                    setDeliveryTyped(true);
                  }
                  setTypedCharges(next);
                }}
              />
            ) : (
              <>
                <Amount
                  label={`Discount${rateLabel(order.chargeRates?.discount ?? charges.rates.discount)}`}
                  value={-charges.discount}
                />
                <Amount
                  label={`VAT${rateLabel(order.chargeRates?.vat)}`}
                  value={charges.vat}
                />
                <Amount
                  label={`Delivery Charge${rateLabel(order.chargeRates?.delivery)}`}
                  value={charges.delivery}
                />
                <Amount
                  label={`Other Charge${rateLabel(order.chargeRates?.other)}`}
                  value={charges.other}
                />
              </>
            )}
            <Amount label="Grand Total" value={charges.total} total />
          </dl>
          <div className="min-w-0 space-y-2 px-4 py-3 max-md:border-t md:order-first md:border-r">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Note
            </h2>
            <p className="whitespace-pre-wrap text-sm">
              {order.customerNote?.trim() || (
                <span className="text-muted-foreground">
                  No note from the customer.
                </span>
              )}
            </p>
            {isPending && (onAccept || onReject) ? (
              <textarea
                value={approvalNote}
                onChange={(event) => setApprovalNote(event.target.value)}
                disabled={reviewing}
                aria-label="Your note to the customer"
                placeholder={
                  allowReviewEdits
                    ? "Your note to the customer, e.g. why a quantity changed"
                    : "Your note to the customer"
                }
                className="min-h-20 w-full rounded-md border bg-background p-2.5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              />
            ) : order.adminNote?.trim() ? (
              <p className="whitespace-pre-wrap text-sm">
                <span className="text-muted-foreground">Your note: </span>
                {order.adminNote}
              </p>
            ) : null}
          </div>
        </div>
      </Panel>

      {beforePayment}

      {/* Payment Summary under the totals column. */}
      {summaries ? (
        <div className={cn("grid gap-4", summaryGrid)}>
          {besidePayment ?? (
            <div aria-hidden="true" className="max-md:hidden" />
          )}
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
      ) : (
        besidePayment
      )}

      <section
        aria-label="Actions"
        className="flex flex-wrap gap-2 [&>*]:min-w-0"
      >
        {canReview ? (
          <Button
            className={cn(
              ACTION_BUTTON,
              "bg-emerald-600 text-white hover:bg-emerald-700",
            )}
            disabled={reviewing}
            onClick={() =>
              onAccept?.({
                approvalNote: note,
                charges: chargeEntries,
                items: order.items.map((item) => ({
                  itemId: item.id,
                  approvedQty: Math.max(0, approvedFor(item)),
                })),
              })
            }
          >
            {reviewing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Accept
          </Button>
        ) : null}
        {isPending && onReject ? (
          <Button
            variant="outline"
            className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
            disabled={reviewing}
            onClick={() => onReject(note)}
          >
            <XCircle className="size-4" />
            Reject
          </Button>
        ) : null}
        {actions}
        {invoiceAction === undefined ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled={purchase.invoices.length === 0}
            onClick={() => {
              if (purchase.invoices.length === 1) {
                setViewInvoiceId(purchase.invoices[0].id);
                return;
              }
              document
                .getElementById("order-invoices")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          >
            <FileText className="size-4" />
            Invoice
          </Button>
        ) : (
          invoiceAction
        )}
        {order.customerPhone ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <a href={`tel:${order.customerPhone}`}>
              <Phone className="size-4" />
              Call
            </a>
          </Button>
        ) : null}
        {moreActions}
      </section>

      {summaries && purchase.invoices.length > 0 ? (
        <Panel title="Order Invoice List" flush id="order-invoices">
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
                  <TableCell className="font-medium tabular-nums">
                    {invoice.invoiceNumber}
                    {isMobile ? (
                      <span className="block font-normal text-muted-foreground">
                        {invoice.location}
                      </span>
                    ) : null}
                  </TableCell>
                  {isMobile ? null : <TableCell>{invoice.location}</TableCell>}
                  <TableCell className="text-right tabular-nums">
                    {invoice.items}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(invoice.amount)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={`View invoice ${invoice.invoiceNumber}`}
                        title="View invoice"
                        onClick={() => setViewInvoiceId(invoice.id)}
                      >
                        <Eye className="size-4" />
                      </Button>
                      <PurchaseOrderStatusBadge
                        status={invoice.stage}
                        iconOnly={isMobile}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      ) : null}

      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}

export function OwnerOrderSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function OwnerOrderNotFound({ listHref }: { listHref: string }) {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
      <Package className="mb-3 size-10 text-muted-foreground/40" />
      <h1 className="text-base font-semibold">Order not found</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        This order does not exist or is not on your account.
      </p>
      <Button asChild variant="outline" size="sm" className="mt-4">
        <Link href={listHref}>Back to orders</Link>
      </Button>
    </div>
  );
}
