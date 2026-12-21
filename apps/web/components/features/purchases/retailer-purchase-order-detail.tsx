"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  useAcceptPurchaseModification,
  useCancelPurchaseOrder,
  useEditPendingPurchaseOrder,
  useMarkPurchaseReceived,
  usePurchaseOrderDetail,
  useRejectPurchaseModification,
  useSavePurchaseOrderNotes,
} from "@/hooks/use-shop-owner-api";
import {
  PurchaseOrderDetailSkeleton,
  PurchaseOrderDetailView,
  type PurchaseOrderHandoffOtp,
  PurchaseOrderNotFound,
} from "./purchase-order-detail-view";
import {
  type BatchDetails,
  CancelOrderDialog,
  EditPendingOrderDialog,
  ReceiveOrderDialog,
} from "./purchase-order-dialogs";

const CANCELLABLE_STATUSES = [
  "pending",
  "approved",
  "confirmed",
  "ready_for_dispatch",
];

/** A retailer's purchase order: receives the whole order at once. */
export function RetailerPurchaseOrderDetail({
  orderId,
  backHref,
}: {
  orderId: number;
  backHref: string;
}) {
  const router = useRouter();
  const { data, isLoading, isError } = usePurchaseOrderDetail(orderId || null);
  const receiveMutation = useMarkPurchaseReceived();
  const cancelMutation = useCancelPurchaseOrder();
  const acceptEdit = useAcceptPurchaseModification();
  const rejectEdit = useRejectPurchaseModification();
  const saveNotes = useSavePurchaseOrderNotes();
  const editMutation = useEditPendingPurchaseOrder();
  const [showEdit, setShowEdit] = useState(false);
  const [editQty, setEditQty] = useState<Record<number, number>>({});
  const [showReceive, setShowReceive] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [receivedItems, setReceivedItems] = useState<Record<number, number>>(
    {},
  );
  const [batchDetails, setBatchDetails] = useState<
    Record<number, BatchDetails>
  >({});

  if (isLoading) return <PurchaseOrderDetailSkeleton />;
  if (isError || !data) return <PurchaseOrderNotFound backHref={backHref} />;

  const { order, purchase, delivery } = data;
  const items = (order.items ?? []) as any[];
  // Client rules cases 1-3: cancel before Accept, after Accept, or after
  // invoice while nothing is delivered (delivered goods use Create Return).
  const anyDelivered = purchase.invoices.some(
    (invoice) => invoice.stage === "delivered",
  );
  const openInvoices = purchase.invoices.filter(
    (invoice) =>
      invoice.stage !== "returned" && invoice.stage !== "cancel_invoice",
  );
  const isInvoiced = openInvoices.length > 0;
  const isCancellable =
    !anyDelivered &&
    (CANCELLABLE_STATUSES.includes(order.status) ||
      (isInvoiced &&
        ["partially_invoiced", "invoiced", "processing"].includes(
          order.status,
        )));
  const isReceivable = order.status === "delivered" && !order.receivedAt;
  // Case 0 of the client's rules: edit until the supplier accepts.
  const isEditable =
    order.status === "pending" && !purchase.awaitingEditApproval;
  const editInfo = {
    shippingName: order.shippingName ?? "",
    shippingPhone: order.shippingPhone ?? "",
    shippingAddress: order.shippingAddress ?? "",
    shippingCity: order.shippingCity ?? "",
    shippingArea: order.shippingArea ?? "",
    customerNote: order.customerNote ?? "",
  };
  const openEdit = () => {
    setEditQty(
      Object.fromEntries(items.map((item) => [item.id, Number(item.quantity)])),
    );
    setShowEdit(true);
  };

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

  return (
    <PurchaseOrderDetailView
      backHref={backHref}
      order={{
        orderNumber: order.orderNumber,
        supplierName: order.warehouseName,
        supplierPhone: order.warehousePhone,
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod,
        paymentPlan: order.paymentPlan ?? null,
        status: order.status,
        items,
        subtotal: order.subtotal,
        discount: order.discount,
        taxAmount: order.taxAmount,
        shippingCost: order.shippingCost,
        deliveryFee: order.deliveryFee,
        shippingFee: order.shippingFee,
        otherCharge: order.otherCharge,
        chargeRates: order.chargeRates ?? null,
        total: order.total,
        customerNote: order.customerNote,
        adminNote: order.adminNote,
        buyerProofs: order.buyerProofs ?? [],
        purchase,
        handoffOtps: (delivery.handoffOtps ?? []) as PurchaseOrderHandoffOtp[],
      }}
      actions={{
        paymentHref: "/dashboard/finance/payable",
        onSaveNotes: (input) =>
          saveNotes.mutateAsync({ orderId: order.id, ...input }),
        onEdit: isEditable ? openEdit : undefined,
        onCancel: isCancellable ? () => setShowCancel(true) : undefined,
        onReceive: isReceivable ? openReceive : undefined,
        onAcceptEdit: () => acceptEdit.mutate({ orderId: order.id }),
        onRejectEdit: () => rejectEdit.mutate({ orderId: order.id }),
        editPending: acceptEdit.isPending || rejectEdit.isPending,
      }}
    >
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
      <EditPendingOrderDialog
        open={showEdit}
        onOpenChange={setShowEdit}
        orderId={order.id}
        items={items}
        quantities={editQty}
        setQuantities={setEditQty}
        info={editInfo}
        pending={editMutation.isPending}
        onConfirm={({ addItems, info }) =>
          editMutation.mutate(
            {
              orderId: order.id,
              items: items.map((item) => ({
                orderItemId: item.id,
                quantity: editQty[item.id] ?? 0,
              })),
              addItems: addItems.length > 0 ? addItems : undefined,
              info,
            },
            { onSuccess: () => setShowEdit(false) },
          )
        }
      />
      <CancelOrderDialog
        open={showCancel}
        onOpenChange={setShowCancel}
        orderNumber={order.orderNumber}
        accepted={order.status !== "pending"}
        invoiced={isInvoiced}
        pending={cancelMutation.isPending}
        onConfirm={() =>
          cancelMutation.mutate(
            { orderId: order.id },
            {
              onSuccess: () => {
                setShowCancel(false);
                router.push(backHref);
              },
            },
          )
        }
      />
    </PurchaseOrderDetailView>
  );
}
