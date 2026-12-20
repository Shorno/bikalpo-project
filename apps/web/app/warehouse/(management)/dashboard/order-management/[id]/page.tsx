"use client";

import {
  computeOrderCharges,
  type OrderChargeEntries,
  orderChargeRateLabel,
} from "@bikalpo-project/api/lib/order-charges";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Package,
  Phone,
  Truck,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import { formatRetailerOrderItemQuantity } from "@/components/features/orders/retailer-order-fulfillment";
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
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import { ORDER_TYPE_LABELS } from "../_components/order-columns";
import { OrderChargesEditor } from "./_components/order-charges-editor";

const LIST_HREF = "/warehouse/dashboard/order-management";

const NO_CHARGES: OrderChargeEntries = {
  discount: { mode: "amount", value: 0 },
  vat: { mode: "amount", value: 0 },
  delivery: { mode: "amount", value: 0 },
  other: { mode: "amount", value: 0 },
};

const PAYMENT_METHODS: Record<string, string> = {
  cash_on_delivery: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  bank_transfer: "Bank Transfer",
  card: "Card",
  credit: "Credit",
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

type Detail = Awaited<ReturnType<typeof orpc.warehouse.getOrderDetail.call>>;
type Item = Detail["order"]["items"][number];

/**
 * A retailer's order to the wholesaler, laid out like the Purchase Order
 * detail (client review 2026-12-12): Order Information, the items with the
 * totals and the note, the Payment Summary, actions, then the invoice list.
 * The item table: Product ID, Product Name + New/Exchange, Variant (size),
 * Requested Qty, Approved Qty, Rate, Value. Invoice Progress and Order
 * Tracking were removed (client 2026-12-14): invoicing has its own page.
 */
export default function OrderManagementDetailPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  const orderId = Number(params.id);

  // Only what the seller typed; an empty cell shows the blurred stock hint.
  const [typedQty, setTypedQty] = useState<Record<number, number>>({});
  const [approvalNote, setApprovalNote] = useState("");
  const [chargeEntries, setChargeEntries] =
    useState<OrderChargeEntries>(NO_CHARGES);
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["warehouse", "order-management-detail", orderId],
    queryFn: () => orpc.warehouse.getOrderDetail.call({ orderId }),
    enabled: Number.isFinite(orderId),
  });

  // Start the charge form from what the order already carries.
  const serverChargeEntries = data?.order.pricingSummary?.chargeEntries;
  useEffect(() => {
    if (serverChargeEntries) setChargeEntries(serverChargeEntries);
  }, [serverChargeEntries]);

  const refresh = () => {
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management"],
    });
    queryClient.invalidateQueries({
      queryKey: ["warehouse", "order-management-detail", orderId],
    });
  };

  const reviewMutation = useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.warehouse.reviewOrder.call>[0],
    ) => orpc.warehouse.reviewOrder.call(input),
    onSuccess: (result) => {
      toast.success(result.message);
      setTypedQty({});
      refresh();
    },
    onError: (error) => toast.error(error.message || "Failed to review order"),
  });

  const prepareMutation = useMutation({
    mutationFn: () => orpc.warehouse.prepareOrderForDispatch.call({ orderId }),
    onSuccess: (result) => {
      toast.success(result.message);
      refresh();
    },
    onError: (error) =>
      toast.error(error.message || "Failed to prepare the order for invoicing"),
  });

  const statusUpdateMutation = useMutation({
    mutationFn: () =>
      orpc.warehouse.updateIncomingOrderStatus.call({
        orderId,
        status: "delivered",
      }),
    onSuccess: (result) => {
      toast.success(result.message);
      refresh();
    },
    onError: (error) => toast.error(error.message || "Failed to update status"),
  });

  const order = data?.order;
  const isPending = order?.status === "pending";

  /** The quantity a line is approved for: typed, saved, else requested. */
  const approvedFor = (item: Item) =>
    isPending
      ? (typedQty[item.id] ?? item.quantity)
      : (item.approvedQty ?? item.quantity);

  const pricing = useMemo(() => {
    const items = order?.items ?? [];
    const subtotal =
      Math.round(
        items.reduce((sum, item) => {
          const qty = isPending
            ? (typedQty[item.id] ?? item.quantity)
            : (item.approvedQty ?? item.quantity);
          return sum + qty * toNumber(item.modifiedUnitPrice ?? item.unitPrice);
        }, 0) * 100,
      ) / 100;
    return { subtotal, charges: computeOrderCharges(subtotal, chargeEntries) };
  }, [order?.items, isPending, typedQty, chargeEntries]);

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (isError || !data || !order) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <Package className="mb-3 size-10 text-muted-foreground/40" />
        <h1 className="text-base font-semibold">Order not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This order does not exist or is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={LIST_HREF}>Back to orders</Link>
        </Button>
      </div>
    );
  }

  const { purchase } = data;
  const payment = purchase.payment;
  const charges = pricing.charges;
  const changedItems = order.items.filter(
    (item) => approvedFor(item) !== item.quantity,
  );
  const busy = reviewMutation.isPending;
  // The charge editor needs room for its one-line rows while pending.
  const summaryGrid = isPending
    ? "md:grid-cols-[minmax(0,1fr)_26rem]"
    : SUMMARY_GRID;

  const acceptOrder = () =>
    reviewMutation.mutate({
      orderId: order.id,
      decision: "accept",
      approvalNote: approvalNote.trim() || undefined,
      charges: chargeEntries,
      items: order.items.map((item) => ({
        itemId: item.id,
        approvedQty: Math.max(0, approvedFor(item)),
      })),
    });
  const rejectOrder = () =>
    reviewMutation.mutate({
      orderId: order.id,
      decision: "reject",
      approvalNote: approvalNote.trim() || undefined,
    });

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
    if (!isPending) {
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
          disabled={busy}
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
          <BackLink href={LIST_HREF}>
            <ArrowLeft className="size-4" />
            Back
          </BackLink>
        </Button>
        <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
          Order #{order.orderNumber}
        </h1>
      </header>

      {order.requiresBuyerAcceptance ? (
        <section className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          The approved quantities changed, so {order.customerName} must accept
          the changes before dispatch.
        </section>
      ) : null}

      <Panel title="Order Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Field label="Order Number" mono>
            {order.orderNumber}
          </Field>
          <Field label="Order Ref" mono>
            {purchase.orderRef ?? "—"}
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
          <Field label="Type">
            {ORDER_TYPE_LABELS[order.type ?? "direct"] ?? "Direct"}
          </Field>
          <Field label="Order Date">{formatDateTime(order.createdAt)}</Field>
          <Field label="Payment Account">
            {PAYMENT_METHODS[order.paymentMethod ?? ""] ??
              String(order.paymentMethod ?? "Cash").replace(/_/g, " ")}
          </Field>
          <Field label="Status">
            {purchase.stage ? (
              <PurchaseOrderStatusBadge
                status={purchase.stage}
                edited={purchase.edited}
                partial={purchase.partial}
              />
            ) : (
              <span className="text-red-700">Rejected</span>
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
                      {isPending ? (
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
            {isPending ? (
              <OrderChargesEditor
                entries={chargeEntries}
                amounts={charges}
                disabled={busy}
                onChange={setChargeEntries}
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
            {isPending ? (
              <textarea
                value={approvalNote}
                onChange={(event) => setApprovalNote(event.target.value)}
                disabled={busy}
                aria-label="Your note to the customer"
                placeholder="Your note to the customer, e.g. why a quantity changed"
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

      {/* Payment Summary under the totals column. */}
      <div className={cn("grid gap-4", summaryGrid)}>
        <div aria-hidden="true" className="max-md:hidden" />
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

      <section
        aria-label="Actions"
        className="flex flex-wrap gap-2 [&>*]:min-w-0"
      >
        {isPending ? (
          <>
            <Button
              className={cn(
                ACTION_BUTTON,
                "bg-emerald-600 text-white hover:bg-emerald-700",
              )}
              disabled={busy}
              onClick={acceptOrder}
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Accept
            </Button>
            <Button
              variant="outline"
              className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
              disabled={busy}
              onClick={rejectOrder}
            >
              <XCircle className="size-4" />
              Reject
            </Button>
          </>
        ) : null}
        {order.canPrepareDispatch ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled={prepareMutation.isPending}
            onClick={() => prepareMutation.mutate()}
          >
            {prepareMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileText className="size-4" />
            )}
            Prepare Invoice
          </Button>
        ) : null}
        {order.canOpenDispatch ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <Link href={`/warehouse/dashboard/invoicing/${order.id}`}>
              <Truck className="size-4" />
              Invoicing
            </Link>
          </Button>
        ) : null}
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
        {order.customerPhone ? (
          <Button asChild variant="outline" className={ACTION_BUTTON}>
            <a href={`tel:${order.customerPhone}`}>
              <Phone className="size-4" />
              Call
            </a>
          </Button>
        ) : null}
        {!isPending &&
        order.status !== "delivered" &&
        order.status !== "cancelled" ? (
          <Button
            variant="outline"
            className={ACTION_BUTTON}
            disabled={statusUpdateMutation.isPending}
            onClick={() => {
              if (
                confirm(
                  "Mark this order as delivered? This adds the stock to the retailer.",
                )
              ) {
                statusUpdateMutation.mutate();
              }
            }}
          >
            {statusUpdateMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Mark Delivered (Temp)
          </Button>
        ) : null}
      </section>

      <Panel title="Order Invoice List" flush id="order-invoices">
        {purchase.invoices.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            {order.status === "cancelled"
              ? "No invoices. This order was cancelled."
              : "No invoices yet. Accept the order, then prepare it for invoicing."}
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
        )}
      </Panel>

      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}
