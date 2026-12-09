"use client";

import type { OrderChargeRates } from "@bikalpo-project/api/lib/order-charges";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CreditCard,
  Eye,
  FileText,
  KeyRound,
  Package,
  PackageCheck,
  Phone,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import {
  formatRetailerOrderItemQuantity,
  getRetailerOrderItemEffectiveQty,
  getRetailerOrderItemOrderedQty,
} from "@/components/features/orders/retailer-order-fulfillment";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import type { orpc } from "@/utils/orpc";
import { purchaseCharges } from "./purchase-order-charges";
import {
  PurchaseOrderNotes,
  type PurchaseOrderNotesInput,
  type PurchaseOrderProof,
} from "./purchase-order-notes";
import { PurchaseOrderStatusBadge } from "./purchase-order-status";

/** The same for a retailer and a wholesaler (one server helper builds it). */
export type PurchaseOrderSummary = Awaited<
  ReturnType<typeof orpc.shopOwner.getPurchaseOrderDetail.call>
>["purchase"];

export type PurchaseOrderHandoffOtp = {
  invoiceId: number;
  invoiceNumber: string;
  label: string;
  otp: string;
};

/** What the detail page shows, whichever side of the platform bought. */
export type PurchaseOrderDetailModel = {
  orderNumber: string;
  supplierName: string;
  supplierPhone: string | null;
  createdAt: string | Date;
  paymentMethod: string | null;
  status: string;
  items: any[];
  subtotal: unknown;
  discount: unknown;
  taxAmount: unknown;
  shippingCost: unknown;
  deliveryFee: unknown;
  shippingFee: unknown;
  otherCharge: unknown;
  chargeRates: OrderChargeRates | null;
  total: unknown;
  customerNote: string | null;
  adminNote: string | null;
  /** PDFs / photos the buyer attached as proof. */
  buyerProofs: PurchaseOrderProof[];
  purchase: PurchaseOrderSummary;
  handoffOtps: PurchaseOrderHandoffOtp[];
};

export type PurchaseOrderDetailActions = {
  paymentHref: string;
  onCancel?: () => void;
  onReceive?: () => void;
  onAcceptEdit?: () => void;
  onRejectEdit?: () => void;
  editPending?: boolean;
  /** A wholesaler receives each delivered invoice (shipment) on its own. */
  onReceiveInvoice?: (invoiceId: number) => void;
  /** Saves the buyer's note and proof files; without it they are read-only. */
  onSaveNotes?: (input: PurchaseOrderNotesInput) => Promise<unknown>;
};

const money = (value: number) =>
  `৳${(Math.round(value * 100) / 100).toLocaleString("en-IN")}`;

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

/**
 * Purchase order details, per the client's document (2026-12): Purchase
 * Information, Product Details with totals and the Note beside them, Upload
 * Proof beside the Payment Summary,
 * Order Tracking, actions, then the order's invoices. Retailer and wholesaler
 * pages wrap it with their own data and actions.
 */
export function PurchaseOrderDetailView({
  order,
  backHref,
  actions,
  children,
}: {
  order: PurchaseOrderDetailModel;
  backHref: string;
  actions: PurchaseOrderDetailActions;
  /** Dialogs of the page. */
  children?: ReactNode;
}) {
  const isMobile = useIsMobile();
  const { purchase, items, handoffOtps } = order;
  const payment = purchase.payment;
  const {
    subtotal,
    discount,
    vat,
    deliveryCharge,
    otherCharge,
    grandTotal,
    percent,
  } = purchaseCharges(order);
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const viewInvoice =
    purchase.invoices.find((invoice) => invoice.id === viewInvoiceId) ?? null;
  // An undelivered invoice shows its OTP in the Status column (client
  // 2026-12-09); any other OTP stays under Order Tracking.
  const otpByInvoice = new Map(
    handoffOtps.map((handoff) => [handoff.invoiceId, handoff]),
  );
  const listedInvoiceIds = new Set(
    purchase.invoices
      .filter((invoice) => invoice.stage !== "delivered")
      .map((invoice) => invoice.id),
  );
  const trackingOtps = handoffOtps.filter(
    (handoff) => !listedInvoiceIds.has(handoff.invoiceId),
  );
  const showInvoiceActions =
    !!actions.onReceiveInvoice &&
    purchase.invoices.some((invoice) => invoice.canReceive || invoice.received);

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
          Order #{order.orderNumber}
        </h1>
      </header>

      {purchase.awaitingEditApproval &&
      actions.onAcceptEdit &&
      actions.onRejectEdit ? (
        <section className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-amber-900">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            {order.supplierName} changed this order. Check the quantities below,
            then accept the changes or reject them to cancel the order.
          </p>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={actions.editPending}
              onClick={actions.onRejectEdit}
            >
              <X className="size-4" />
              Reject
            </Button>
            <Button
              size="sm"
              disabled={actions.editPending}
              onClick={actions.onAcceptEdit}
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
            {order.supplierName}
            {order.supplierPhone ? (
              <span className="text-muted-foreground">
                {" "}
                ({order.supplierPhone})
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
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[52%]" />
              <col className="w-[20%]" />
              <col className="w-[28%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              {isMobile ? null : <TableHead>Product Code</TableHead>}
              <TableHead>Product</TableHead>
              <TableHead>{isMobile ? "Type" : "Variant"}</TableHead>
              {isMobile ? null : (
                <TableHead className="text-right">Qty</TableHead>
              )}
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
              // 13-digit code of the size and Type bought: what its barcode carries.
              const productCode = item.productCode || "—";
              // "Brand + Variant", e.g. "ACI + 50KG".
              const variant =
                item.variantLabel ||
                item.productSize ||
                item.variant?.unitLabel ||
                "—";
              const quantity = (
                <>
                  {formatRetailerOrderItemQuantity(qty, item)}
                  {ordered !== qty ? (
                    <span
                      className="text-muted-foreground"
                      title="Ordered quantity"
                    >
                      {" "}
                      ({ordered})
                    </span>
                  ) : null}
                </>
              );
              if (isMobile) {
                // Phone (client 2026-12-09): "Product - variant 1" with the
                // Product Code under it, then variant 2 (the Type), then the
                // rate with the quantity under it.
                return (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-normal align-top">
                      <span className="block font-medium">
                        {item.productName}
                        {item.variantSize ? ` - ${item.variantSize}` : ""}
                      </span>
                      <span className="block tabular-nums text-muted-foreground">
                        {productCode}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      {item.saleType ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-normal text-right align-top tabular-nums">
                      <span className="block">{money(rate)}</span>
                      <span className="block text-muted-foreground">
                        × {quantity}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              }
              return (
                <TableRow key={item.id}>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {productCode}
                  </TableCell>
                  <TableCell className="font-medium">
                    {item.productName}
                  </TableCell>
                  <TableCell>{variant}</TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums">
                    {quantity}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(rate)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {money(qty * rate)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {/* Note fills the space beside Subtotal → Grand Total; below md
            it follows the totals (client 2026-12-08). */}
        <div className={cn("grid border-t", SUMMARY_GRID)}>
          <dl className="space-y-1 px-4 py-3 text-sm">
            <Amount label="Subtotal" value={subtotal} />
            <Amount label={`Discount${percent.discount}`} value={-discount} />
            <Amount label={`VAT${percent.vat}`} value={vat} />
            <Amount
              label={`Delivery Charge${percent.delivery}`}
              value={deliveryCharge}
            />
            <Amount
              label={`Other Charge${percent.other}`}
              value={otherCharge}
            />
            <Amount label="Grand Total" value={grandTotal} total />
          </dl>
          <div className="min-w-0 space-y-2 px-4 py-3 max-md:border-t md:order-first md:border-r">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Note
            </h2>
            <PurchaseOrderNotes
              part="note"
              note={order.customerNote}
              supplierNote={order.adminNote}
              proofs={order.buyerProofs}
              onSave={actions.onSaveNotes}
            />
          </div>
        </div>
      </Panel>

      {/* Upload Proof level with the Payment Summary, which is as wide as
          the Subtotal → Grand Total block above it (client 2026-12-08). */}
      <div className={cn("grid gap-4", SUMMARY_GRID)}>
        <Panel title="Upload Proof">
          <PurchaseOrderNotes
            part="proofs"
            note={order.customerNote}
            supplierNote={order.adminNote}
            proofs={order.buyerProofs}
            onSave={actions.onSaveNotes}
          />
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
          splitOnMobile
        />
        {trackingOtps.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
            {trackingOtps.map((handoff) => (
              <div
                key={handoff.invoiceId}
                className="flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm"
              >
                <KeyRound className="size-4 text-blue-700" aria-hidden="true" />
                <span className="text-muted-foreground">
                  {handoff.label} · {handoff.invoiceNumber}
                </span>
                <output className="text-base font-bold tracking-[0.18em] tabular-nums">
                  {handoff.otp}
                </output>
              </div>
            ))}
          </div>
        ) : null}
      </Panel>

      {/* One row, short labels (client 2026-12-09). */}
      <section aria-label="Actions" className="flex gap-2 [&>*]:min-w-0">
        <Button
          variant="outline"
          className={ACTION_BUTTON}
          disabled={purchase.invoices.length === 0}
          onClick={() => {
            // One invoice opens it; several scroll to the invoice list.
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
        {payment.due > 0 && purchase.invoices.length > 0 ? (
          <Button asChild className={ACTION_BUTTON}>
            <Link href={actions.paymentHref}>
              <CreditCard className="size-4" />
              Payment
            </Link>
          </Button>
        ) : null}
        {actions.onCancel ? (
          <Button
            variant="outline"
            className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
            onClick={actions.onCancel}
          >
            <XCircle className="size-4" />
            Cancel
          </Button>
        ) : null}
        {actions.onReceive ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            onClick={actions.onReceive}
          >
            <PackageCheck className="size-4" />
            Receive
          </Button>
        ) : null}
        {order.supplierPhone ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <a href={`tel:${order.supplierPhone}`}>
              <Phone className="size-4" />
              Call
            </a>
          </Button>
        ) : null}
      </section>

      <Panel title="Order Invoice List" flush id="order-invoices">
        {purchase.invoices.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No invoices yet. The supplier invoices the order after accepting it.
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
                {showInvoiceActions ? (
                  <TableHead>
                    <span className="sr-only">Receive</span>
                  </TableHead>
                ) : null}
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
                    {/* View icon in front of the status (client 2026-12-09). */}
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
                    {invoice.stage !== "delivered" &&
                    otpByInvoice.has(invoice.id) ? (
                      <div className="mt-1 flex items-center gap-1 whitespace-nowrap">
                        <KeyRound
                          className="size-3.5 shrink-0 text-blue-700"
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          {otpByInvoice.get(invoice.id)?.label}
                        </span>
                        <output
                          className="text-sm font-bold tracking-[0.15em] tabular-nums"
                          title={otpByInvoice.get(invoice.id)?.label}
                        >
                          {otpByInvoice.get(invoice.id)?.otp}
                        </output>
                      </div>
                    ) : null}
                  </TableCell>
                  {showInvoiceActions ? (
                    <TableCell className="text-right">
                      {invoice.canReceive ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() => actions.onReceiveInvoice?.(invoice.id)}
                        >
                          <PackageCheck className="size-3.5" />
                          Receive
                        </Button>
                      ) : invoice.received ? (
                        <span className="text-xs text-muted-foreground">
                          Received
                        </span>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <InvoiceDialog
        invoice={viewInvoice}
        onClose={() => setViewInvoiceId(null)}
      />

      {children}
    </div>
  );
}

const ACTION_BUTTON =
  "h-9 flex-1 px-2 text-xs sm:flex-none sm:px-3 sm:text-sm max-[380px]:[&_svg]:hidden";

type PurchaseOrderInvoice = PurchaseOrderSummary["invoices"][number];

/** One invoice's lines, opened from the invoice list's view icon. */
function InvoiceDialog({
  invoice,
  onClose,
}: {
  invoice: PurchaseOrderInvoice | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!invoice} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {invoice ? (
          <>
            <DialogHeader>
              <DialogTitle className="tabular-nums">
                Invoice {invoice.invoiceNumber}
              </DialogTitle>
              <DialogDescription>
                {formatDateTime(invoice.createdAt)} · {invoice.location}
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center justify-between gap-2">
              <PurchaseOrderStatusBadge status={invoice.stage} />
              {invoice.received ? (
                <span className="text-xs text-muted-foreground">Received</span>
              ) : null}
            </div>
            <Table className="text-xs sm:text-sm">
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.lines.map((line) => (
                  <TableRow key={line.id}>
                    <TableCell className="whitespace-normal">
                      {line.productName || "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {line.quantity}
                      {line.quantityUnit ? ` ${line.quantityUnit}` : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(line.unitPrice)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(line.lineTotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex items-center justify-between border-t pt-3 text-sm font-semibold">
              <span>Invoice total</span>
              <span className="tabular-nums">{money(invoice.amount)}</span>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function PurchaseOrderDetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-36 w-full" />
      <Skeleton className="h-56 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

export function PurchaseOrderNotFound({ backHref }: { backHref: string }) {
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

/**
 * Left: Note / Upload Proof. Right: totals / Payment Summary at one width,
 * so the right-hand blocks line up edge to edge.
 */
const SUMMARY_GRID = "md:grid-cols-[minmax(0,1fr)_20rem]";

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
        className={cn("min-w-0 font-medium", mono && "tabular-nums")}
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
          "tabular-nums",
          emphasis && "font-semibold text-red-700",
        )}
      >
        {value < 0 ? `− ${money(-value)}` : money(value || 0)}
      </dd>
    </div>
  );
}
