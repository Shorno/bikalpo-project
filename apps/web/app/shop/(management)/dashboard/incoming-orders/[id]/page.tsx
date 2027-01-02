"use client";

import {
  authorizeShopPermission,
  type ShopPermissionAction,
  type ShopPermissionResource,
} from "@bikalpo-project/auth/shop-permissions";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileText,
  Loader2,
  WalletIcon,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { use, useState } from "react";
import { toast } from "sonner";
import { CustomerPayDialog } from "@/components/features/customers/customer-pay-dialog";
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
import { Input } from "@/components/ui/input";
import {
  useAcceptIncomingOrder,
  useCancelIncomingOrder,
  useCompleteIncomingInvoice,
  useCreateIncomingOrderInvoice,
  useDeliveryOrder,
  useIncomingOrderDetail,
  useRejectIncomingOrder,
  useVerifyIncomingSelfPickup,
} from "@/hooks/use-shop-owner-api";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";
import {
  CompleteDeliveryDialog,
  type DeliveryHandoff,
} from "../../delivery/_components/complete-delivery-dialog";

const LIST_HREF = "/dashboard/incoming-orders";

/**
 * A consumer's order to the shop, one step at a time (client 2027-01-02):
 * Accept or Reject, then Invoicing or Cancel, then the customer's code, which
 * turns Invoice into Submit and completes the order. Quantities and charges
 * stay as the consumer ordered. A delivery man is sent from the Delivery page.
 * Once invoiced, a payment the consumer sent is received here, in the Pay
 * window of the customer's page.
 */
export default function IncomingOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const orderId = Number.parseInt(id, 10);
  const query = useIncomingOrderDetail(orderId);
  const queryClient = useQueryClient();
  const access = useShopMyAccess();
  const accept = useAcceptIncomingOrder();
  const reject = useRejectIncomingOrder();
  const cancel = useCancelIncomingOrder();
  const createInvoice = useCreateIncomingOrderInvoice();
  const complete = useCompleteIncomingInvoice();
  const verifyPickup = useVerifyIncomingSelfPickup();
  // What the handover needs: the empties an Exchange order brings back.
  const delivery = useDeliveryOrder(
    orderId,
    (query.data?.order.invoices.length ?? 0) > 0,
  );
  // The note typed beside the order is kept while Reject asks to confirm.
  const [ending, setEnding] = useState<{
    kind: "reject" | "cancel";
    note?: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [receiving, setReceiving] = useState(false);
  const [countingEmpties, setCountingEmpties] = useState(false);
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

  const { order, purchase, pickupAvailable, sentPayment } = query.data;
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
  // The customer's code ends the order, whoever brings it.
  const handover =
    invoice &&
    !finished &&
    invoice.fulfillmentMode &&
    can("shop_delivery_management", "update")
      ? delivery.data
      : undefined;
  const due = Number(order.dueAmount);
  const canReceive =
    !!sentPayment &&
    !!invoice &&
    due > 0 &&
    !["cancelled", "returned"].includes(order.status) &&
    can("shop_customers", "update");
  const completing = complete.isPending || verifyPickup.isPending;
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

  const handOver = (handoff: DeliveryHandoff) => {
    if (!invoice) return;
    const input = { invoiceId: invoice.id, otp: code, ...handoff };
    const outcome = {
      onSuccess: () => {
        setCountingEmpties(false);
        setCode("");
        toast.success(`Order ${order.orderNumber} is complete`);
      },
      onError: failed,
    };
    if (invoice.fulfillmentMode === "self_pickup") {
      verifyPickup.mutate(input, outcome);
    } else {
      complete.mutate(input, outcome);
    }
  };
  const submitCode = () => {
    if (handover && handover.empties.length > 0) {
      setCountingEmpties(true);
    } else {
      handOver({ acceptedReturns: [], handoffBalancePaid: false });
    }
  };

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
            value:
              invoice && can("shop_delivery_management", "view") ? (
                <Link
                  href={`/dashboard/delivery/${order.id}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {receivesBy ? "Self Pickup" : "Delivery"}
                </Link>
              ) : receivesBy ? (
                "Self Pickup"
              ) : (
                "Delivery"
              ),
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
            ? (note) => setEnding({ kind: "reject", note })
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
        summaries={false}
        actions={
          invoicing ? (
            <>
              <Button
                className={ACTION_BUTTON}
                disabled={createInvoice.isPending || uploading}
                onClick={generateInvoice}
              >
                {createInvoice.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <FileText className="size-4" />
                )}
                Invoicing
              </Button>
              <Button
                variant="outline"
                className={cn(ACTION_BUTTON, "text-red-700 hover:text-red-800")}
                disabled={createInvoice.isPending || cancel.isPending}
                onClick={() => setEnding({ kind: "cancel" })}
              >
                <XCircle className="size-4" />
                Cancel
              </Button>
            </>
          ) : canReceive ? (
            <Button
              variant="outline"
              // A row of its own on a phone: the label needs the room.
              className={cn(ACTION_BUTTON, "max-sm:basis-full")}
              onClick={() => setReceiving(true)}
            >
              <WalletIcon className="size-4" />
              Receive Payment
            </Button>
          ) : null
        }
        invoiceAction={
          !invoice ? null : handover && code ? (
            <Button
              className={ACTION_BUTTON}
              disabled={code.length !== 4 || completing}
              onClick={submitCode}
            >
              {completing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Submit
            </Button>
          ) : undefined
        }
        moreActions={
          handover ? (
            <Input
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              value={code}
              disabled={completing}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="OTP"
              aria-label="Customer's OTP"
              className="h-9 w-24 text-center tabular-nums max-sm:flex-1"
            />
          ) : null
        }
      />

      <CustomerPayDialog
        customerName={order.shippingName || "the customer"}
        purchases={[
          {
            rowId: String(order.id),
            kind: "order",
            id: order.id,
            number: order.orderNumber,
            date: order.createdAt,
            due,
          },
        ]}
        rowId={receiving ? String(order.id) : null}
        sent={sentPayment}
        onClose={() => setReceiving(false)}
        onPaid={() =>
          void queryClient.invalidateQueries({
            queryKey: orpc.shopOwner.getIncomingOrderById.key({
              input: { orderId },
            }),
          })
        }
      />

      <AlertDialog
        open={ending !== null}
        onOpenChange={(open) => !open && setEnding(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ending?.kind === "cancel" ? "Cancel" : "Reject"} this order?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The products set aside for it go back to your stock. This cannot
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep order</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (ending?.kind === "cancel") {
                  cancel.mutate(
                    { orderId },
                    {
                      onSuccess: () =>
                        toast.success(`Order ${order.orderNumber} cancelled`),
                      onError: failed,
                    },
                  );
                  return;
                }
                reject.mutate(
                  { orderId, approvalNote: ending?.note },
                  {
                    onSuccess: (result) => toast.success(result.message),
                    onError: failed,
                  },
                );
              }}
            >
              {ending?.kind === "cancel" ? "Cancel" : "Reject"} order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {countingEmpties && handover ? (
        <CompleteDeliveryDialog
          delivery={handover}
          pending={completing}
          onClose={() => setCountingEmpties(false)}
          onConfirm={handOver}
        />
      ) : null}
    </>
  );
}
