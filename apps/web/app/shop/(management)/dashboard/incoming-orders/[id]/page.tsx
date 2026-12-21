"use client";

import {
  authorizeShopPermission,
  type ShopPermissionAction,
  type ShopPermissionResource,
} from "@bikalpo-project/auth/shop-permissions";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  FileText,
  Phone,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";
import {
  consumerDeliveryState,
  consumerOrderStatus,
  isOpenConsumerInvoice,
  nextConsumerInvoiceStep,
} from "@/components/features/fulfillment/consumer-order-status";
import { FulfillmentStatus } from "@/components/features/fulfillment/fulfillment-desk";
import { InvoicePreviewDialog } from "@/components/features/invoices/invoice-preview-dialog";
import {
  ACTION_BUTTON,
  Amount,
  Field,
  Panel,
  SUMMARY_GRID,
} from "@/components/features/purchases/purchase-order-detail-view";
import { BackLink } from "@/components/navigation/back-link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
  useApproveIncomingOrder,
  useCancelIncomingOrder,
  useIncomingOrderDetail,
} from "@/hooks/use-shop-owner-api";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { orderPaymentLabel } from "@/lib/order-payment-label";
import { cn } from "@/lib/utils";
import {
  type RetailInvoiceAction,
  RetailerDispatchModal,
} from "../../dispatch-orders/_components/retailer-dispatch-modal";

const LIST_HREF = "/dashboard/incoming-orders";

const money = (value: unknown) =>
  `৳${(Math.round(Number(value || 0) * 100) / 100).toLocaleString("en-IN")}`;

const dateTime = (value: string | Date) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * A consumer's order to the shop, laid out like the wholesaler's order detail.
 * Its one invoice is made, completed and cancelled here; there is no separate
 * invoicing list (client 2026-12-21). A delivered invoice shows on Sales.
 */
export default function IncomingOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const orderId = Number.parseInt(id, 10);
  const isMobile = useIsMobile();
  const query = useIncomingOrderDetail(orderId);
  const access = useShopMyAccess();
  const approve = useApproveIncomingOrder();
  const cancel = useCancelIncomingOrder();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [invoiceAction, setInvoiceAction] =
    useState<RetailInvoiceAction | null>(null);
  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const order = query.data?.order;

  // Only what the person's role may do; the server checks the same.
  const can = (
    resource: ShopPermissionResource,
    action: ShopPermissionAction,
  ) =>
    access.data
      ? authorizeShopPermission(access.data.permissions, resource, action)
      : false;

  const approveOrder = () =>
    approve.mutate(
      { orderId },
      {
        onSuccess: () => toast.success("Order approved. Create its invoice."),
        onError: (error) => toast.error(error.message),
      },
    );
  const cancelOrder = () =>
    cancel.mutate(
      { orderId },
      {
        onSuccess: () => {
          toast.success("Order cancelled");
          setCancelOpen(false);
        },
        onError: (error) => toast.error(error.message),
      },
    );

  const header = (
    <div className="flex min-w-0 items-center gap-2">
      <Button asChild variant="outline" size="sm">
        <BackLink href={LIST_HREF}>
          <ArrowLeft className="size-4" />
          Back
        </BackLink>
      </Button>
      <h1 className="min-w-0 truncate text-base font-semibold sm:text-lg">
        {order ? `Order #${order.orderNumber}` : "Order"}
      </h1>
    </div>
  );

  if (!order) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        {header}
        {query.isLoading ? (
          <>
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-56 w-full" />
          </>
        ) : (
          <p className="rounded-lg border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
            This order could not be found.
          </p>
        )}
      </div>
    );
  }

  // One order has one invoice.
  const invoice =
    order.invoices.find((entry) => entry.invoiceType === "main") ??
    order.invoices[0] ??
    null;
  const step = nextConsumerInvoiceStep(order.status, invoice);
  const canHandle = can("shop_delivery_management", "update");
  const canTakeStep =
    step === "create" ? can("shop_incoming_orders", "update") : canHandle;
  // The rider's latest trip with this invoice; none while it waits for one.
  const trip =
    invoice && invoice.deliveryStatus !== "not_assigned"
      ? order.deliveryLinks
          .filter((link) => link.invoiceId === invoice.id)
          .sort((a, b) => b.id - a.id)[0]
      : undefined;
  const riderName =
    trip?.group?.deliveryman?.name ?? invoice?.deliveryman?.name ?? null;
  const address = [
    order.shippingAddress,
    order.shippingArea,
    order.shippingCity,
  ]
    .filter(Boolean)
    .join(", ");
  const cellPad = isMobile ? "px-2" : undefined;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        {header}
        {order.status === "pending" ? (
          <div className="flex w-full gap-2 sm:w-auto">
            {can("shop_incoming_orders", "update") ? (
              <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className={ACTION_BUTTON}>
                    <X className="size-4" />
                    Cancel Order
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Cancel this order?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Reserved retailer stock will be restored. This cannot be
                      undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep order</AlertDialogCancel>
                    <AlertDialogAction onClick={cancelOrder}>
                      Cancel order
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
            {can("shop_incoming_orders", "approve") ? (
              <Button
                className={ACTION_BUTTON}
                onClick={approveOrder}
                disabled={approve.isPending}
              >
                <Check className="size-4" />
                Approve Order
              </Button>
            ) : null}
          </div>
        ) : null}
      </header>

      <Panel title="Order Information">
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 max-sm:[&>div]:grid-cols-[6.5rem_1fr]">
          <Field label="Customer">{order.shippingName}</Field>
          <Field label="Phone" mono>
            {order.shippingPhone ? (
              <a
                href={`tel:${order.shippingPhone}`}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <Phone className="size-3.5 text-muted-foreground" />
                {order.shippingPhone}
              </a>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Address">{address || "—"}</Field>
          <Field label="Order Date">{dateTime(order.createdAt)}</Field>
          <Field label="Payment">
            {orderPaymentLabel(order)}
            {order.paymentReference ? (
              <span className="text-muted-foreground">
                {" "}
                (Ref: {order.paymentReference})
              </span>
            ) : null}
          </Field>
          <Field label="Status">
            <FulfillmentStatus
              status={consumerOrderStatus(order.status, invoice)}
            />
          </Field>
          {order.customerNote?.trim() ? (
            <Field label="Note">
              <span className="whitespace-pre-wrap">{order.customerNote}</span>
            </Field>
          ) : null}
        </dl>
      </Panel>

      <Panel title="Invoice">
        {invoice ? (
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 max-sm:[&>div]:grid-cols-[6.5rem_1fr]">
            <Field label="Invoice ID" mono>
              {invoice.invoiceNumber}
            </Field>
            <Field label="Amount" mono>
              {money(invoice.grandTotal)}
            </Field>
            <Field label="Receives by">
              {invoice.fulfillmentMode === "self_pickup"
                ? "Self Pickup"
                : invoice.fulfillmentMode
                  ? "Delivery"
                  : "—"}
            </Field>
            <Field label="Delivery">
              {consumerDeliveryState(invoice, riderName)}
            </Field>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            {step === "create"
              ? "No invoice yet. One invoice covers the whole order."
              : order.status === "pending"
                ? "Approve the order, then create its invoice here."
                : "This order has no invoice."}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
          {step && canTakeStep ? (
            <Button
              className={ACTION_BUTTON}
              onClick={() => setInvoiceAction("next")}
            >
              {step === "create" ? (
                <FileText className="size-4" />
              ) : step === "choose_mode" ? (
                <Truck className="size-4" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              {step === "create"
                ? "Create Invoice"
                : step === "choose_mode"
                  ? "Delivery or Pickup"
                  : "Order Complete"}
            </Button>
          ) : null}
          {invoice ? (
            <Button
              variant="outline"
              className={ACTION_BUTTON}
              onClick={() => setViewInvoiceId(invoice.id)}
            >
              <FileText className="size-4" />
              View Invoice
            </Button>
          ) : null}
          {step === "complete" &&
          invoice?.deliveryStatus === "not_assigned" &&
          can("shop_delivery_management", "view") ? (
            <Button asChild variant="outline" className={ACTION_BUTTON}>
              <Link href="/dashboard/delivery-management">
                <Truck className="size-4" />
                Assign Delivery
              </Link>
            </Button>
          ) : null}
          {isOpenConsumerInvoice(invoice) && canHandle ? (
            <Button
              variant="outline"
              className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
              onClick={() => setInvoiceAction("cancel")}
            >
              <XCircle className="size-4" />
              Cancel Invoice
            </Button>
          ) : null}
        </div>
      </Panel>

      <Panel title="Order Items" flush>
        <Table className={isMobile ? "table-fixed text-xs" : undefined}>
          {isMobile ? (
            <colgroup>
              <col className="w-[40%]" />
              <col className="w-[16%]" />
              <col className="w-[21%]" />
              <col className="w-[23%]" />
            </colgroup>
          ) : null}
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className={cellPad}>Product</TableHead>
              {isMobile ? null : <TableHead>Size</TableHead>}
              <TableHead className={cn("text-right", cellPad)}>Qty</TableHead>
              <TableHead className={cn("text-right", cellPad)}>Rate</TableHead>
              <TableHead className={cn("text-right", cellPad)}>Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell
                  className={cn("whitespace-normal font-medium", cellPad)}
                >
                  {item.productName}
                  {isMobile && item.productSize ? (
                    <span className="block font-normal text-muted-foreground">
                      {item.productSize}
                    </span>
                  ) : null}
                </TableCell>
                {isMobile ? null : (
                  <TableCell>{item.productSize || "—"}</TableCell>
                )}
                <TableCell
                  className={cn(
                    "whitespace-normal text-right tabular-nums",
                    cellPad,
                  )}
                >
                  {item.quantity} {item.quantityUnit}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", cellPad)}>
                  {money(item.unitPrice)}
                </TableCell>
                <TableCell
                  className={cn("text-right font-medium tabular-nums", cellPad)}
                >
                  {money(item.totalPrice)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className={cn("grid border-t", SUMMARY_GRID)}>
          <div aria-hidden="true" className="max-md:hidden" />
          <dl className="space-y-1 px-4 py-3 text-sm">
            <Amount label="Subtotal" value={Number(order.subtotal)} />
            {Number(order.discount) > 0 ? (
              <Amount label="Discount" value={-Number(order.discount)} />
            ) : null}
            {Number(order.taxAmount) > 0 ? (
              <Amount label="VAT" value={Number(order.taxAmount)} />
            ) : null}
            <Amount label="Delivery" value={Number(order.shippingCost)} />
            <Amount label="Total" value={Number(order.total)} total />
          </dl>
        </div>
      </Panel>

      <RetailerDispatchModal
        action={invoiceAction}
        order={{ ...order, invoice }}
        pickupAvailable={query.data?.pickupAvailable ?? false}
        pickupLocation={query.data?.pickupLocation ?? null}
        onClose={() => setInvoiceAction(null)}
      />
      <InvoicePreviewDialog
        invoiceId={viewInvoiceId}
        onClose={() => setViewInvoiceId(null)}
      />
    </div>
  );
}
