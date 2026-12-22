"use client";

import { authorizeShopPermission } from "@bikalpo-project/auth/shop-permissions";
import { ArrowLeft, Loader2, Package, Truck, X } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  DeliveryModeBar,
  type DeliveryOption,
} from "@/components/features/orders/delivery-mode-bar";
import {
  CancelInvoiceDialog,
  formatInvoiceDate,
  InfoRow,
  InvoiceHandoverRow,
  Notice,
} from "@/components/features/orders/invoice-handover";
import { OrderFlowStepper } from "@/components/features/orders/order-flow-stepper";
import {
  Amount,
  Panel,
  SUMMARY_GRID,
} from "@/components/features/purchases/purchase-order-detail-view";
import { PurchaseOrderNotes } from "@/components/features/purchases/purchase-order-notes";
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
import {
  useCancelIncomingInvoice,
  useCompleteIncomingInvoice,
  useConfigureIncomingOrderFulfillment,
  useDeliveryOrder,
  useSaveDeliveryNotes,
  useVerifyIncomingSelfPickup,
} from "@/hooks/use-shop-owner-api";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { cn } from "@/lib/utils";
import { AssignDeliveryDialog } from "../_components/assign-delivery-dialog";
import {
  CompleteDeliveryDialog,
  type DeliveryHandoff,
} from "../_components/complete-delivery-dialog";
import {
  type DeliveryOrder,
  deliveryModeLabel,
} from "../_components/delivery-labels";

const LIST_HREF = "/dashboard/delivery";
const money = (value: number) => `৳${value.toLocaleString("en-IN")}`;

/**
 * One order's delivery, laid out as the wholesaler's Invoicing page (client
 * 2026-12-23): Info, the invoiced items with the charges, Note / Upload Proof
 * beside the Payment Summary, then Order Tracking with Assign Delivery, Order
 * Complete and Cancel Invoice under it. The invoice itself is made on the
 * order (client 2026-12-21).
 */
export default function DeliveryOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const orderId = Number.parseInt(use(params).orderId, 10);
  const query = useDeliveryOrder(orderId);

  if (query.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-sm flex-col items-center justify-center text-center">
        <Package className="mb-3 size-10 text-muted-foreground/40" />
        <h1 className="text-base font-semibold">Nothing to deliver</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          This order has no invoice yet, or it is not on your account.
        </p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link href={LIST_HREF}>Back to Delivery</Link>
        </Button>
      </div>
    );
  }
  return <DeliveryDetail delivery={query.data} />;
}

function DeliveryDetail({ delivery }: { delivery: DeliveryOrder }) {
  const { order, invoice, payment, deliveryman } = delivery;
  const access = useShopMyAccess();
  const configure = useConfigureIncomingOrderFulfillment();
  const verifyPickup = useVerifyIncomingSelfPickup();
  const complete = useCompleteIncomingInvoice();
  const cancel = useCancelIncomingInvoice();
  const saveNotes = useSaveDeliveryNotes();
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<DeliveryOption>("internal_delivery");
  const [viewing, setViewing] = useState(false);
  const [dialog, setDialog] = useState<"assign" | "complete" | "cancel" | null>(
    null,
  );

  // Only what the person's role may do; the server checks the same.
  const canHandle = access.data
    ? authorizeShopPermission(
        access.data.permissions,
        "shop_delivery_management",
        "update",
      )
    : false;
  const open = !invoice.finished;
  const pickup = invoice.fulfillmentMode === "self_pickup";
  const completing = verifyPickup.isPending || complete.isPending;
  const busy = completing || configure.isPending || cancel.isPending;
  const paymentState =
    invoice.status === "cancel_invoice"
      ? "Cancelled"
      : payment.due <= 0
        ? "Paid"
        : payment.paid > 0
          ? "Partial"
          : "Unpaid";

  const outcome = (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      setDialog(null);
      setCode("");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
  const handOver = (handoff: DeliveryHandoff) =>
    pickup
      ? verifyPickup.mutate(
          { invoiceId: invoice.id, otp: code, ...handoff },
          outcome(`${invoice.invoiceNumber} is picked up`),
        )
      : complete.mutate(
          { invoiceId: invoice.id, ...handoff },
          outcome(`${invoice.invoiceNumber} is delivered`),
        );

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
        <Button asChild variant="outline" size="sm">
          <BackLink href={LIST_HREF}>
            <ArrowLeft className="size-4" />
            Back
          </BackLink>
        </Button>
        <h1 className="truncate text-center text-base font-semibold sm:text-lg">
          ORDER #{order.orderNumber}
        </h1>
        <Button
          asChild
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Close"
        >
          <Link href={LIST_HREF}>
            <X className="size-4" />
          </Link>
        </Button>
      </header>

      <Panel title="Info">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-flow-row-dense sm:grid-cols-2">
          <InfoRow side="left" label="ID" mono>
            <Link
              href={`/dashboard/incoming-orders/${order.id}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {order.orderNumber}
            </Link>
          </InfoRow>
          <InfoRow side="right" label="Customer">
            {order.customerName}
            {order.customerCode ? (
              <span className="text-muted-foreground">
                {" "}
                ({order.customerCode})
              </span>
            ) : null}
          </InfoRow>
          <InfoRow side="right" label="Mobile" mono>
            <a
              href={`tel:${order.customerPhone}`}
              className="underline-offset-4 hover:underline"
            >
              {order.customerPhone}
            </a>
          </InfoRow>
          <InfoRow side="left" label="Invoice ID" mono>
            <button
              type="button"
              onClick={() => setViewing(true)}
              className="text-primary underline-offset-4 hover:underline"
            >
              {invoice.invoiceNumber}
            </button>
          </InfoRow>
          <InfoRow side="left" label="Invoice Date">
            {formatInvoiceDate(invoice.createdAt)}
          </InfoRow>
          <InfoRow side="right" label="Address">
            {order.address ?? "—"}
          </InfoRow>
          <InfoRow side="right" label="Payment / Ref">
            {orderPaymentLabel(order)}
            <span className="text-muted-foreground">
              {payment.reference ? ` / ${payment.reference}` : null} /{" "}
              {paymentState}
            </span>
          </InfoRow>
          <InfoRow side="left" label="Delivery">
            {deliveryModeLabel(invoice.fulfillmentMode)}
            {deliveryman ? (
              <span className="text-muted-foreground">
                {" "}
                / {deliveryman.name}
                {deliveryman.phone ? ` (${deliveryman.phone})` : null}
              </span>
            ) : null}
          </InfoRow>
          <InfoRow side="left" label="Status">
            <PurchaseOrderStatusBadge status={invoice.status} />
          </InfoRow>
        </dl>
      </Panel>

      {invoice.status === "delivered" ? (
        <Notice tone="emerald">
          {pickup ? "Picked up" : "Delivered"}. This order is now in Sales.
        </Notice>
      ) : invoice.status === "cancel_invoice" ? (
        <Notice tone="amber">
          This invoice was cancelled and returned in full.
          {delivery.reason ? ` Reason: ${delivery.reason}` : null}
        </Notice>
      ) : invoice.status === "failed" ? (
        <Notice tone="amber">
          {deliveryman?.name ?? "The delivery man"} could not deliver it
          {delivery.reason ? `: ${delivery.reason}` : ""}. Send it out again, or
          complete it yourself.
        </Notice>
      ) : null}

      {/* An older invoice was made before its delivery mode was chosen. */}
      {open && !invoice.fulfillmentMode && canHandle ? (
        <Panel title="Delivery Mode">
          <DeliveryModeBar
            value={mode}
            onChange={setMode}
            disabled={busy}
            pickupUnavailable={
              delivery.pickupAvailable
                ? undefined
                : "Add your shop address to offer self pickup"
            }
          />
          <div className="mt-3 flex justify-end">
            <Button
              disabled={busy}
              onClick={() =>
                configure.mutate(
                  {
                    invoiceId: invoice.id,
                    fulfillmentMode:
                      mode === "self_pickup" ? "self_pickup" : "delivery",
                  },
                  outcome("Delivery mode saved"),
                )
              }
            >
              {configure.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              Save Delivery Mode
            </Button>
          </div>
        </Panel>
      ) : null}

      <Panel title="Item Breakdown" flush>
        <DeliveryItems items={invoice.items} />
        <div className="border-t">
          <dl className="space-y-1 px-4 py-3 text-sm md:ml-auto md:w-80">
            <Amount label="Subtotal" value={invoice.charges.subtotal} />
            <Amount label="Discount" value={-invoice.charges.discount} />
            <Amount label="VAT" value={invoice.charges.vat} />
            <Amount label="Delivery Charge" value={invoice.charges.delivery} />
            <Amount label="Other Charge" value={invoice.charges.other} />
            <Amount
              label="Grand Total"
              value={invoice.charges.grandTotal}
              total
            />
          </dl>
        </div>
      </Panel>

      <div className={cn("grid gap-4", SUMMARY_GRID)}>
        <Panel title="Note">
          {order.customerNote?.trim() ? (
            <div className="mb-4 rounded-md bg-muted/50 px-3 py-2 text-sm">
              <p className="text-xs text-muted-foreground">
                Note from the customer
              </p>
              <p className="whitespace-pre-wrap">{order.customerNote}</p>
            </div>
          ) : null}
          <PurchaseOrderNotes
            note={invoice.note}
            supplierNote={null}
            proofs={invoice.proofs}
            placeholder="Write a note about this delivery…"
            onSave={
              canHandle
                ? (input) =>
                    saveNotes.mutateAsync({ invoiceId: invoice.id, ...input })
                : undefined
            }
          />
        </Panel>
        <Panel title="Payment Summary">
          <dl className="space-y-1 text-sm">
            <Amount label="Grand Total" value={payment.total} />
            <Amount label="Paid Amount" value={payment.paid} />
            {payment.returned > 0 ? (
              <Amount label="Return Amount" value={payment.returned} />
            ) : null}
            <Amount label="Balance Amount" value={payment.due} total />
          </dl>
        </Panel>
      </div>

      <Panel title="Order Tracking">
        <OrderFlowStepper
          variant="inline"
          steps={delivery.tracking}
          showTime
          splitOnMobile
        />
        {open && canHandle ? (
          <ul className="mt-4 rounded-lg border">
            <InvoiceHandoverRow
              invoiceNumber={invoice.invoiceNumber}
              detail={`${
                pickup
                  ? "Self Pickup: ask the customer for the pickup code"
                  : deliveryman
                    ? `${deliveryman.name} · Internal Delivery`
                    : deliveryModeLabel(invoice.fulfillmentMode)
              } · ${money(invoice.charges.grandTotal)}`}
              pickup={pickup}
              code={code}
              onCodeChange={setCode}
              completing={completing}
              disabled={busy}
              waitsFor={
                invoice.fulfillmentMode
                  ? undefined
                  : "Choose the delivery mode first"
              }
              onView={() => setViewing(true)}
              onComplete={() =>
                // A code is confirmation enough, unless empties come back.
                pickup && delivery.empties.length === 0
                  ? handOver({ acceptedReturns: [], handoffBalancePaid: false })
                  : setDialog("complete")
              }
              onCancel={() => setDialog("cancel")}
            >
              {invoice.fulfillmentMode === "internal_delivery" &&
              invoice.status !== "delivering" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  disabled={busy}
                  onClick={() => setDialog("assign")}
                >
                  <Truck className="size-4" />
                  {invoice.status === "assigned"
                    ? "Change Delivery Man"
                    : "Assign Delivery"}
                </Button>
              ) : null}
            </InvoiceHandoverRow>
          </ul>
        ) : null}
      </Panel>

      <AssignDeliveryDialog
        open={dialog === "assign"}
        delivery={delivery}
        onClose={() => setDialog(null)}
      />
      {dialog === "complete" ? (
        <CompleteDeliveryDialog
          delivery={delivery}
          pending={completing}
          onClose={() => setDialog(null)}
          onConfirm={handOver}
        />
      ) : null}
      <CancelInvoiceDialog
        invoiceNumber={dialog === "cancel" ? invoice.invoiceNumber : null}
        description="The whole invoice is returned: its stock goes back to your shop, its amount comes off the customer's due, and it shows in Sales Return."
        pending={cancel.isPending}
        onClose={() => setDialog(null)}
        onConfirm={(reason) =>
          cancel.mutate(
            { invoiceId: invoice.id, reason },
            outcome(`${invoice.invoiceNumber} is cancelled`),
          )
        }
      />
      <InvoicePreviewDialog
        invoiceId={viewing ? invoice.id : null}
        onClose={() => setViewing(false)}
      />
    </div>
  );
}

/** What is on the invoice, in the order's own item columns. */
function DeliveryItems({
  items,
}: {
  items: DeliveryOrder["invoice"]["items"];
}) {
  const isMobile = useIsMobile();
  if (isMobile) {
    return (
      <Table className="table-fixed text-xs">
        <colgroup>
          <col className="w-[48%]" />
          <col className="w-[20%]" />
          <col className="w-[32%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead>Product</TableHead>
            <TableHead>Variant</TableHead>
            <TableHead className="text-right">Rate</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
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
              <TableCell className="text-right align-top tabular-nums">
                <span className="block">{money(item.unitPrice)}</span>
                <span className="block text-muted-foreground">
                  × {item.quantity}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableHead>Product ID</TableHead>
          <TableHead>Product Name</TableHead>
          <TableHead>Variant</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="text-right">Rate</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="tabular-nums text-muted-foreground">
              {item.productCode ?? "—"}
            </TableCell>
            <TableCell className="font-medium">
              {item.productName}
              {item.saleType ? (
                <span className="text-muted-foreground">
                  {" "}
                  - {item.saleType}
                </span>
              ) : null}
            </TableCell>
            <TableCell>{item.variantSize ?? "—"}</TableCell>
            <TableCell className="text-right tabular-nums">
              {item.quantity}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {money(item.unitPrice)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
