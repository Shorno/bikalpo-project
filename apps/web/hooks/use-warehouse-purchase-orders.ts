import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { PurchaseOrderStage } from "@/hooks/use-shop-owner-api";
import { orpc } from "@/utils/orpc";

/**
 * A wholesaler's Supplier Purchases (orders to its own suppliers), on the
 * same Purchase Orders layout as the retailer's (client, 2026-12).
 */

export function useWarehousePurchaseOrderList(input: {
  search?: string;
  stage?: PurchaseOrderStage;
  supplier?: string;
  dateFrom?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.warehouse.getPurchaseOrderList.queryOptions({
      input: {
        search: input.search || undefined,
        stage: input.stage,
        supplier: input.supplier,
        dateFrom: input.dateFrom,
        page: input.page ?? 1,
        limit: input.limit ?? 20,
      },
      placeholderData: (previous) => previous,
      staleTime: 1000 * 30,
    }),
  );
}

export function useWarehousePurchaseOverview(period: "month" | "year") {
  return useQuery(
    orpc.warehouse.getPurchaseOverview.queryOptions({
      input: { period },
      placeholderData: (previous) => previous,
      staleTime: 1000 * 60,
    }),
  );
}

export function useWarehousePurchaseOrderDetail(orderId: number | null) {
  return useQuery(
    orpc.warehouse.getMyOrderDetail.queryOptions({
      input: { orderId: orderId! },
      enabled: !!orderId,
      staleTime: 1000 * 30,
      refetchInterval: 30_000,
    }),
  );
}

function useInvalidatePurchases() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: orpc.warehouse.getMyOrderDetail.key() });
    qc.invalidateQueries({
      queryKey: orpc.warehouse.getPurchaseOrderList.key(),
    });
    qc.invalidateQueries({
      queryKey: orpc.warehouse.getPurchaseOverview.key(),
    });
    qc.invalidateQueries({ queryKey: orpc.warehouse.getMyOrders.key() });
  };
}

function errorToast(fallback: string) {
  return (error: unknown) =>
    toast.error(error instanceof Error ? error.message : fallback);
}

export function useWarehousePurchaseActions() {
  const qc = useQueryClient();
  const invalidate = useInvalidatePurchases();
  const done = (fallback: string) => (result: { message?: string }) => {
    toast.success(result.message || fallback);
    invalidate();
  };

  return {
    cancel: useMutation({
      mutationFn: (orderId: number) =>
        orpc.warehouse.cancelWarehouseSupplierOrder.call({ orderId }),
      onSuccess: done("Order cancelled"),
      onError: errorToast("Failed to cancel order"),
    }),
    acceptEdit: useMutation({
      mutationFn: (orderId: number) =>
        orpc.warehouse.acceptWarehouseSupplierModification.call({ orderId }),
      onSuccess: done("Changes accepted"),
      onError: errorToast("Failed to accept the changes"),
    }),
    rejectEdit: useMutation({
      mutationFn: (orderId: number) =>
        orpc.warehouse.rejectWarehouseSupplierModification.call({ orderId }),
      onSuccess: done("Changes rejected"),
      onError: errorToast("Failed to reject the changes"),
    }),
    receiveOrder: useMutation({
      mutationFn: (input: {
        orderId: number;
        receivedItems: { itemId: number; receivedQty: number }[];
      }) => orpc.warehouse.receiveWarehouseSupplierOrder.call(input),
      onSuccess: done("Order received"),
      onError: errorToast("Failed to receive order"),
    }),
    /** Note and proof files; the notes panel shows its own toasts. */
    saveNotes: useMutation({
      mutationFn: (
        input: Parameters<typeof orpc.warehouse.updatePurchaseOrderNotes.call>[0],
      ) => orpc.warehouse.updatePurchaseOrderNotes.call(input),
      onSuccess: () =>
        qc.invalidateQueries({
          queryKey: orpc.warehouse.getMyOrderDetail.key(),
        }),
    }),
    receiveShipment: useMutation({
      mutationFn: (input: {
        invoiceId: number;
        receivedItems: { invoiceItemId: number; receivedQty: number }[];
      }) => orpc.warehouse.receiveWarehouseSupplierShipment.call(input),
      onSuccess: done("Shipment received"),
      onError: errorToast("Failed to receive shipment"),
    }),
  };
}
