"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  useWarehousePurchaseActions,
  useWarehousePurchaseOrderDetail,
} from "@/hooks/use-warehouse-purchase-orders";
import {
  PurchaseOrderDetailSkeleton,
  PurchaseOrderDetailView,
  PurchaseOrderNotFound,
} from "./purchase-order-detail-view";
import {
  type BatchDetails,
  CancelOrderDialog,
  ReceiveOrderDialog,
  ReceiveShipmentDialog,
} from "./purchase-order-dialogs";

const CANCELLABLE_STATUSES = [
  "pending",
  "approved",
  "confirmed",
  "ready_for_dispatch",
];

/**
 * A wholesaler's purchase from its own supplier (Supplier Purchases). Each
 * delivered invoice is received on its own; an order delivered without
 * invoices is received as a whole.
 */
export function WholesalerPurchaseOrderDetail({
  orderId,
  backHref,
}: {
  orderId: number;
  backHref: string;
}) {
  const router = useRouter();
  const { data, isLoading, isError } = useWarehousePurchaseOrderDetail(
    orderId || null,
  );
  const actions = useWarehousePurchaseActions();
  const [showReceive, setShowReceive] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [receivedItems, setReceivedItems] = useState<Record<number, number>>(
    {},
  );
  const [batchDetails, setBatchDetails] = useState<
    Record<number, BatchDetails>
  >({});
  const [shipmentId, setShipmentId] = useState<number | null>(null);
  const [shipmentItems, setShipmentItems] = useState<Record<number, number>>(
    {},
  );

  if (isLoading) return <PurchaseOrderDetailSkeleton />;
  if (isError || !data) return <PurchaseOrderNotFound backHref={backHref} />;

  const { order, purchase, shipments } = data;
  const items = (order.items ?? []) as any[];
  const isCancellable = CANCELLABLE_STATUSES.includes(order.status);
  const shipmentPending = shipments.some((shipment) => shipment.canReceive);
  const isReceivable =
    order.status === "delivered" && !order.receivedAt && !shipmentPending;
  const shipment = shipments.find((row) => row.invoiceId === shipmentId);

  const openReceive = () => {
    const initial: Record<number, number> = {};
    for (const item of items) {
      initial[item.id] = item.modifiedQty ?? item.quantity;
    }
    setReceivedItems(initial);
    setBatchDetails({});
    setShowReceive(true);
  };

  const openShipment = (invoiceId: number) => {
    const row = shipments.find((item) => item.invoiceId === invoiceId);
    if (!row) return;
    setShipmentItems(
      Object.fromEntries(row.items.map((item) => [item.id, item.quantity])),
    );
    setShipmentId(invoiceId);
  };

  return (
    <PurchaseOrderDetailView
      backHref={backHref}
      order={{
        orderNumber: order.orderNumber,
        supplierName: order.supplierWarehouseName,
        supplierPhone: order.supplierWarehousePhone,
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
        handoffOtps: shipments
          .filter((row) => row.otp)
          .map((row) => ({
            invoiceId: row.invoiceId,
            invoiceNumber: row.invoiceNumber,
            label:
              row.fulfillmentMode === "self_pickup"
                ? "Pickup OTP"
                : "Delivery OTP",
            otp: row.otp as string,
          })),
      }}
      actions={{
        paymentHref: "/warehouse/dashboard/finance/payable",
        onSaveNotes: (input) =>
          actions.saveNotes.mutateAsync({ orderId: order.id, ...input }),
        onCancel: isCancellable ? () => setShowCancel(true) : undefined,
        onReceive: isReceivable ? openReceive : undefined,
        onAcceptEdit: () => actions.acceptEdit.mutate(order.id),
        onRejectEdit: () => actions.rejectEdit.mutate(order.id),
        editPending:
          actions.acceptEdit.isPending || actions.rejectEdit.isPending,
        onReceiveInvoice: openShipment,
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
        pending={actions.receiveOrder.isPending}
        onConfirm={() =>
          actions.receiveOrder.mutate(
            {
              orderId: order.id,
              receivedItems: Object.entries(receivedItems).map(
                ([id, quantity]) => ({
                  itemId: Number(id),
                  receivedQty: quantity,
                }),
              ),
            },
            { onSuccess: () => setShowReceive(false) },
          )
        }
      />
      <ReceiveShipmentDialog
        open={!!shipment}
        onOpenChange={(open) => {
          if (!open) setShipmentId(null);
        }}
        invoiceNumber={shipment?.invoiceNumber ?? ""}
        items={shipment?.items ?? []}
        receivedItems={shipmentItems}
        setReceivedItems={setShipmentItems}
        pending={actions.receiveShipment.isPending}
        onConfirm={() => {
          if (!shipment) return;
          actions.receiveShipment.mutate(
            {
              invoiceId: shipment.invoiceId,
              receivedItems: Object.entries(shipmentItems).map(
                ([id, quantity]) => ({
                  invoiceItemId: Number(id),
                  receivedQty: quantity,
                }),
              ),
            },
            { onSuccess: () => setShipmentId(null) },
          );
        }}
      />
      <CancelOrderDialog
        open={showCancel}
        onOpenChange={setShowCancel}
        orderNumber={order.orderNumber}
        accepted={order.status !== "pending"}
        invoiced={false}
        pending={actions.cancel.isPending}
        onConfirm={() =>
          actions.cancel.mutate(order.id, {
            onSuccess: () => {
              setShowCancel(false);
              router.push(backHref);
            },
          })
        }
      />
    </PurchaseOrderDetailView>
  );
}
