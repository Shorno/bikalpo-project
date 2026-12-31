"use client";

import {
  authorizeShopPermission,
  type ShopPermissionAction,
  type ShopPermissionResource,
} from "@bikalpo-project/auth/shop-permissions";
import { FileText, Loader2, Truck } from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";
import {
  DeliveryModeBar,
  type DeliveryOption,
} from "@/components/features/orders/delivery-mode-bar";
import { InvoiceNotePanel } from "@/components/features/orders/invoice-note-panel";
import {
  OwnerOrderDetail,
  OwnerOrderNotFound,
  OwnerOrderSkeleton,
} from "@/components/features/orders/owner-order-detail";
import {
  ACTION_BUTTON,
  Panel,
} from "@/components/features/purchases/purchase-order-detail-view";
import type { PurchaseOrderProof } from "@/components/features/purchases/purchase-order-notes";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  useAcceptIncomingOrder,
  useCreateIncomingOrderInvoice,
  useIncomingOrderDetail,
  useRejectIncomingOrder,
} from "@/hooks/use-shop-owner-api";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { cn } from "@/lib/utils";

const LIST_HREF = "/dashboard/incoming-orders";
/** On a phone the main step takes a row. */
const WIDE_ACTION = cn(ACTION_BUTTON, "max-sm:basis-full");

/**
 * A consumer's order to the shop: accept or reject it as placed, then make
 * its one invoice here. Quantities and charges stay as the consumer ordered.
 * There is no separate invoicing page (client 2026-12-21); the invoice is
 * delivered from the Delivery page.
 */
export default function IncomingOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const orderId = Number.parseInt(id, 10);
  const query = useIncomingOrderDetail(orderId);
  const access = useShopMyAccess();
  const accept = useAcceptIncomingOrder();
  const reject = useRejectIncomingOrder();
  const createInvoice = useCreateIncomingOrderInvoice();
  // The note typed beside the order, kept while Reject asks to confirm.
  const [rejecting, setRejecting] = useState<{ note?: string } | null>(null);
  // Until the retailer picks one, what the consumer chose at checkout.
  const [pickedMode, setPickedMode] = useState<DeliveryOption | null>(null);
  const [note, setNote] = useState("");
  const [proofs, setProofs] = useState<PurchaseOrderProof[]>([]);
  const [uploading, setUploading] = useState(false);

  // Only what the person's role may do; the server checks the same.
  const can = (
    resource: ShopPermissionResource,
    action: ShopPermissionAction,
  ) =>
    access.data
      ? authorizeShopPermission(access.data.permissions, resource, action)
      : false;

  if (query.isLoading) return <OwnerOrderSkeleton />;
  if (!query.data) return <OwnerOrderNotFound listHref={LIST_HREF} />;

  const { order, purchase, pickupAvailable } = query.data;
  // One order has one invoice.
  const invoice =
    order.invoices.find((entry) => entry.invoiceType === "main") ??
    order.invoices[0] ??
    null;
  const invoicing =
    !invoice &&
    ["confirmed", "ready_for_dispatch"].includes(order.status) &&
    can("shop_incoming_orders", "update");
  const finished =
    !!invoice && ["delivered", "returned"].includes(invoice.deliveryStatus);
  const wantsPickup = order.deliveryMode === "self_pickup";
  const mode =
    pickedMode ??
    (wantsPickup && pickupAvailable ? "self_pickup" : "internal_delivery");
  const reviewing = accept.isPending || reject.isPending;
  const receivesBy = invoice?.fulfillmentMode
    ? invoice.fulfillmentMode === "self_pickup"
    : wantsPickup;

  const failed = (error: Error) => {
    toast.error(error.message);
  };
  const generateInvoice = () =>
    createInvoice.mutate(
      {
        orderId,
        fulfillmentMode: mode === "self_pickup" ? "self_pickup" : "delivery",
        note: note.trim() || undefined,
        proofs: proofs.length > 0 ? proofs : undefined,
      },
      {
        onSuccess: (result) =>
          toast.success(`Invoice ${result.invoice.invoiceNumber} created`),
        onError: failed,
      },
    );

  return (
    <>
      <OwnerOrderDetail
        listHref={LIST_HREF}
        order={{
          ...order,
          customerName: order.shippingName,
          customerPhone: order.shippingPhone,
        }}
        purchase={purchase}
        facts={[
          {
            label: "Receives By",
            value: receivesBy ? "Self Pickup" : "Delivery",
          },
          {
            label: "Address",
            value:
              [order.shippingAddress, order.shippingArea, order.shippingCity]
                .filter(Boolean)
                .join(", ") || "—",
          },
        ]}
        reviewing={reviewing}
        allowReviewEdits={false}
        onAccept={
          can("shop_incoming_orders", "approve")
            ? (acceptance) =>
                accept.mutate(
                  { orderId, approvalNote: acceptance.approvalNote },
                  {
                    onSuccess: (result) => toast.success(result.message),
                    onError: failed,
                  },
                )
            : undefined
        }
        onReject={
          can("shop_incoming_orders", "update")
            ? (approvalNote) => setRejecting({ note: approvalNote })
            : undefined
        }
        waiveDelivery={invoicing && mode === "self_pickup"}
        beforePayment={
          invoicing ? (
            <Panel title="Delivery Mode">
              <DeliveryModeBar
                value={mode}
                onChange={setPickedMode}
                disabled={createInvoice.isPending}
                pickupUnavailable={
                  pickupAvailable
                    ? undefined
                    : "Add your shop address to offer self pickup"
                }
              />
            </Panel>
          ) : null
        }
        besidePayment={
          invoicing ? (
            <InvoiceNotePanel
              note={note}
              onNoteChange={setNote}
              proofs={proofs}
              onProofsChange={setProofs}
              onUploadingChange={setUploading}
              disabled={createInvoice.isPending}
            />
          ) : undefined
        }
        actions={
          <>
            {invoicing ? (
              <Button
                className={WIDE_ACTION}
                disabled={createInvoice.isPending || uploading}
                onClick={generateInvoice}
              >
                {createInvoice.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileText className="size-4" />
                )}
                Generate Invoice
              </Button>
            ) : null}
            {invoice && can("shop_delivery_management", "view") ? (
              <Button
                asChild
                variant={finished ? "outline" : "default"}
                className={finished ? ACTION_BUTTON : WIDE_ACTION}
              >
                <Link href={`/dashboard/delivery/${order.id}`}>
                  <Truck className="size-4" />
                  Delivery
                </Link>
              </Button>
            ) : null}
          </>
        }
        noInvoices={
          order.status === "pending"
            ? "No invoice yet. Accept the order first."
            : "No invoice yet. One invoice covers the whole order."
        }
      />

      <AlertDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject this order?</AlertDialogTitle>
            <AlertDialogDescription>
              The products set aside for it go back to your stock. This cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep order</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                reject.mutate(
                  { orderId, approvalNote: rejecting?.note },
                  {
                    onSuccess: (result) => toast.success(result.message),
                    onError: failed,
                  },
                )
              }
            >
              Reject order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
