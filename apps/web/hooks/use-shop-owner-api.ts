/**
 * ORPC-powered React hooks for the Shop Owner API.
 *
 * B2B queries: product browsing with TRADE variant filtering.
 * Management queries: retail product catalog and inventory.
 */

"use client";

import type { FulfillmentMode } from "@bikalpo-project/db/fulfillment";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { orpc } from "@/utils/orpc";

// ────────────────────────────────────────────────────────────────
// B2B QUERY HOOKS (Shop Owner as Buyer)
// ────────────────────────────────────────────────────────────────

/** Paginated wholesale product listing (TRADE variants only) */
export function useShopOwnerProducts(filters: {
  category?: string | null;
  subcategory?: string | null;
  brand?: string | null;
  minPrice?: string | null;
  maxPrice?: string | null;
  inStock?: string | null;
  search?: string | null;
  sort?: string | null;
  page?: string;
  limit?: string;
}) {
  return useQuery(
    orpc.shopOwner.getProducts.queryOptions({
      input: filters,
      staleTime: 1000 * 60 * 2,
    }),
  );
}

/** Product detail with TRADE variants only */
export function useShopOwnerProductDetails(slug: string) {
  return useQuery(
    orpc.shopOwner.getProductDetails.queryOptions({
      input: { slug },
      enabled: !!slug,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// B2B CONNECTION HOOKS
// ────────────────────────────────────────────────────────────────

/** Get all warehouse connections for this shop */
export function useMyWarehouses(
  status?: "all" | "active" | "pending" | "disconnected",
) {
  return useQuery(
    orpc.shopOwner.getMyWarehouses.queryOptions({
      input: { status: status ?? "all" },
      staleTime: 1000 * 30,
    }),
  );
}

/** Lookup a warehouse by slug/code without connecting */
export function useLookupWarehouse(warehouseSlug: string) {
  return useQuery(
    orpc.shopOwner.lookupWarehouseByCode.queryOptions({
      input: { warehouseSlug },
      enabled: !!warehouseSlug,
      retry: false, // Don't retry on 404
    }),
  );
}

/** Request access to a warehouse */
export function useConnectToWarehouse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { warehouseSlug: string }) =>
      orpc.shopOwner.connectToWarehouse.call(input),
    onSuccess: (data) => {
      if (data.status === "already_connected") {
        toast.info(data.message);
      } else if (data.status === "already_pending") {
        toast.info(data.message);
      } else {
        toast.success(data.message || "Connection request sent");
      }
      qc.invalidateQueries({ queryKey: orpc.shopOwner.getMyWarehouses.key() });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to connect to warehouse");
    },
  });
}

/** Cancel a pending warehouse request */
export function useCancelWarehouseRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { connectionId: number }) =>
      orpc.shopOwner.cancelWarehouseRequest.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Request cancelled");
      qc.invalidateQueries({ queryKey: orpc.shopOwner.getMyWarehouses.key() });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to cancel request");
    },
  });
}

/** Disconnect from an active warehouse */
export function useDisconnectWarehouse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { connectionId: number }) =>
      orpc.shopOwner.disconnectWarehouse.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Disconnected successfully");
      qc.invalidateQueries({ queryKey: orpc.shopOwner.getMyWarehouses.key() });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to disconnect");
    },
  });
}

// ────────────────────────────────────────────────────────────────
// MANAGEMENT QUERY HOOKS (Shop Owner as Seller)
// ────────────────────────────────────────────────────────────────

/** Aggregated stock overview KPIs for the dashboard */
export function useStockOverview() {
  return useQuery(
    orpc.shopOwner.getStockOverview.queryOptions({
      input: undefined,
      staleTime: 1000 * 60 * 2, // 2 min cache
    }),
  );
}

/** Real-time Stock: one row per product with its breakdown and status. */
export function useRealtimeStock() {
  return useQuery(
    orpc.shopOwner.getRealtimeStock.queryOptions({
      staleTime: 1000 * 30, // 30s for real-time feel
    }),
  );
}

/** Saves a product's low-stock limit and refreshes the stock lists. */
export function useSetProductLowStockLevel() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.setProductLowStockLevel.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getRealtimeStock.key(),
        });
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getRealtimeStockProduct.key(),
        });
      },
    }),
  );
}

/** Low stock products with variant-level detail */
export function useLowStockProducts() {
  return useQuery(
    orpc.shopOwner.getLowStockProducts.queryOptions({
      input: undefined,
      staleTime: 1000 * 60, // 1 min cache
    }),
  );
}

/** Batch page: every size holding stock from a batch. */
export function useBatchStock() {
  return useQuery(
    orpc.shopOwner.getBatchStock.queryOptions({
      staleTime: 1000 * 60, // 1 min cache
    }),
  );
}

/** Expired Products: products with stock in an expired or expiring batch. */
export function useExpiryStock() {
  return useQuery(
    orpc.shopOwner.getExpiryStock.queryOptions({
      staleTime: 1000 * 60, // 1 min cache
    }),
  );
}

/** Saves how many days before expiry a product shows as expiring. */
export function useSetProductExpiryAlertDays() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.setProductExpiryAlertDays.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getExpiryStock.key(),
        });
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getRealtimeStock.key(),
        });
      },
    }),
  );
}

/** Empty pack collection and return tracking */
export function useEmptyPackSummary() {
  return useQuery(
    orpc.shopOwner.getEmptyPackSummary.queryOptions({
      input: undefined,
      staleTime: 1000 * 60 * 2, // 2 min cache
    }),
  );
}

/** B2B → B2C conversion history */
export function useConversionHistory() {
  return useQuery(
    orpc.shopOwner.getConversionHistory.queryOptions({
      input: undefined,
      staleTime: 1000 * 60 * 2, // 2 min cache
    }),
  );
}

/** Approved warehouse catalog for retailer ordering */
export function useWarehouseCatalog(params: {
  warehouseSlug: string;
  search?: string;
  page?: string;
  limit?: string;
  enabled?: boolean;
}) {
  return useQuery(
    orpc.shopOwner.getWarehouseProductsFiltered.queryOptions({
      input: {
        warehouseSlug: params.warehouseSlug,
        search: params.search || undefined,
        page: params.page ?? "1",
        limit: params.limit ?? "100",
      },
      enabled: params.enabled ?? Boolean(params.warehouseSlug),
      staleTime: 1000 * 30,
    }),
  );
}

/** Place a retailer purchase order to a connected warehouse */
export function usePlaceWarehouseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      warehouseSlug: string;
      items: Array<{
        variantId: number;
        quantity: number;
        fulfillmentMode?: FulfillmentMode;
        supplyMode?: FulfillmentMode;
        targetVariantId?: number | null;
        cylinderSaleMode?: "new" | "exchange";
      }>;
      shippingName: string;
      shippingPhone: string;
      shippingAddress: string;
      shippingCity: string;
      customerNote?: string;
    }) => orpc.shopOwner.placeWarehouseOrder.call(input),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getConnectedWarehouses"],
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getWarehouseProductsFiltered"],
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getConversionHistory"],
      });
    },
  });
}

/** Shop owner's retail product catalog (RETAIL variants) */
export function useMyRetailProducts(params?: {
  search?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getMyRetailProducts.queryOptions({
      input: {
        search: params?.search,
        page: params?.page ?? 1,
        limit: params?.limit ?? 20,
      },
      staleTime: 1000 * 60 * 2,
    }),
  );
}

/** Shop owner's inventory summary */
export function useMyInventory() {
  return useQuery(
    orpc.shopOwner.getMyInventory.queryOptions({
      input: undefined,
      staleTime: 1000 * 60 * 2,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// ORDER & DASHBOARD HOOKS
// ────────────────────────────────────────────────────────────────

/** Shop owner's B2B purchase orders */
export function useMyOrders(params?: {
  status?:
    | "pending"
    | "confirmed"
    | "processing"
    | "delivered"
    | "returned"
    | "cancelled";
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getMyOrders.queryOptions({
      input: {
        status: params?.status,
        page: params?.page ?? 1,
        limit: params?.limit ?? 20,
      },
      staleTime: 1000 * 60,
    }),
  );
}

/** Purchase orders with search, filters, and KPIs */
export function usePurchaseOrders(params?: {
  search?: string;
  status?: "pending" | "confirmed" | "processing" | "delivered" | "cancelled";
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getPurchaseOrders.queryOptions({
      input: {
        search: params?.search || undefined,
        status: params?.status,
        dateFrom: params?.dateFrom,
        dateTo: params?.dateTo,
        page: params?.page ?? 1,
        limit: params?.limit ?? 20,
      },
      staleTime: 1000 * 30,
    }),
  );
}

export type PurchaseOrderStage =
  | "submitted"
  | "accepted"
  | "invoiced"
  | "delivering"
  | "delivered"
  // Cancelled orders stay on the list (client rules 2026-12-20).
  | "cancelled"
  | "cancel_order"
  | "rejected";

/** Purchase Orders list: one row per order, in the client's five statuses. */
export function usePurchaseOrderList(input: {
  search?: string;
  stage?: PurchaseOrderStage;
  supplier?: string;
  dateFrom?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getPurchaseOrderList.queryOptions({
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

/** Purchase Performance Overview and the Last Order Status. */
export function usePurchaseOverview(period: "month" | "year") {
  return useQuery(
    orpc.shopOwner.getPurchaseOverview.queryOptions({
      input: { period },
      placeholderData: (previous) => previous,
      staleTime: 1000 * 60,
    }),
  );
}

/** Purchases recognized when wholesale stock was received. */
export function usePurchaseReport(params: {
  dateFrom: string;
  dateTo: string;
  warehouseId?: string;
}) {
  return useQuery(
    orpc.shopOwner.getPurchaseReport.queryOptions({
      input: params,
      staleTime: 1000 * 30,
    }),
  );
}

/** Supplier invoices recognized after wholesale stock was received. */
export function useAccountsPayableReport(params: {
  dateFrom: string;
  dateTo: string;
  supplierKey?: string;
}) {
  return useQuery(
    orpc.shopOwner.getAccountsPayableReport.queryOptions({
      input: params,
      staleTime: 1000 * 30,
    }),
  );
}

/** Full detail for a single purchase order */
export function usePurchaseOrderDetail(orderId: number | null) {
  return useQuery(
    orpc.shopOwner.getPurchaseOrderDetail.queryOptions({
      input: { orderId: orderId! },
      enabled: !!orderId,
      staleTime: 1000 * 30,
      refetchInterval: (query) => {
        const data = query.state.data;
        const status = data?.order.displayStatus || data?.order.status;

        return status && ["delivered", "returned", "cancelled"].includes(status)
          ? false
          : 15_000;
      },
    }),
  );
}

/** Mark a purchase order as received */
export function useMarkPurchaseReceived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      orderId: number;
      receivedItems?: {
        itemId: number;
        receivedQty: number;
        batchNo?: string | null;
        manufactureDate?: string | null;
        expiryDate?: string | null;
      }[];
    }) => orpc.shopOwner.markPurchaseReceived.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Order received successfully");
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseOrders"] });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderList.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOverview.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseReport.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getAccountsPayableReport.key(),
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getPurchaseOrderDetail"],
      });
      qc.invalidateQueries({ queryKey: ["shopOwner", "getMyOrders"] });
      qc.invalidateQueries({
        queryKey: orpc.balanceSheet.getBalanceSheet.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.finance.getGeneralLedger.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.purchaseLifecycle.getHistory.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.purchaseLifecycle.getDetail.key(),
      });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to receive order");
    },
  });
}

/** Cancel a purchase order */
/** Save the retailer's note and proof files on a purchase order (the caller toasts). */
export function useSavePurchaseOrderNotes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.shopOwner.updatePurchaseOrderNotes.call>[0],
    ) => orpc.shopOwner.updatePurchaseOrderNotes.call(input),
    onSuccess: () =>
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderDetail.key(),
      }),
  });
}

export function useCancelPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: number }) =>
      orpc.shopOwner.cancelPurchaseOrder.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Order cancelled");
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseOrders"] });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderList.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOverview.key(),
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getPurchaseOrderDetail"],
      });
      qc.invalidateQueries({ queryKey: ["shopOwner", "getMyOrders"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to cancel order");
    },
  });
}

/** Buyer edits a purchase order before the supplier accepts (client 2026-12-20). */
export function useEditPendingPurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.shopOwner.editPendingPurchaseOrder.call>[0],
    ) => orpc.shopOwner.editPendingPurchaseOrder.call(input),
    onSuccess: () => {
      toast.success("Order updated");
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderDetail.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderList.key(),
      });
    },
    onError: (err: any) => toast.error(err.message || "Could not update"),
  });
}

/** Accept wholesaler's modifications */
export function useAcceptPurchaseModification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: number }) =>
      orpc.shopOwner.acceptPurchaseModification.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Modifications accepted");
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseTracking"] });
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseOrders"] });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderList.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOverview.key(),
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getPurchaseOrderDetail"],
      });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to accept modifications");
    },
  });
}

/** Reject wholesaler's modifications (cancels order) */
export function useRejectPurchaseModification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { orderId: number }) =>
      orpc.shopOwner.rejectPurchaseModification.call(input),
    onSuccess: (data) => {
      toast.success(data.message || "Order cancelled");
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseTracking"] });
      qc.invalidateQueries({ queryKey: ["shopOwner", "getPurchaseOrders"] });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOrderList.key(),
      });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getPurchaseOverview.key(),
      });
      qc.invalidateQueries({
        queryKey: ["shopOwner", "getPurchaseOrderDetail"],
      });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to reject modifications");
    },
  });
}

/** Purchase history with stock impact and trends */
export function usePurchaseHistory(params?: {
  search?: string;
  status?: "delivered" | "cancelled" | "returned";
  warehouseId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getPurchaseHistory.queryOptions({
      input: {
        search: params?.search || undefined,
        status: params?.status,
        warehouseId: params?.warehouseId,
        dateFrom: params?.dateFrom,
        dateTo: params?.dateTo,
        page: params?.page ?? 1,
        limit: params?.limit ?? 20,
      },
      staleTime: 1000 * 30,
    }),
  );
}

/** List of suppliers (warehouses this shop has ordered from) */
export function useMySuppliers(params?: {
  search?: string;
  status?: "all" | "with_due" | "no_due";
}) {
  return useQuery(
    orpc.shopOwner.getMySuppliers.queryOptions({
      input: {
        search: params?.search || undefined,
        status: params?.status ?? "all",
      },
      staleTime: 1000 * 30,
    }),
  );
}

/** Active platform-connected suppliers with network filters */
export function useConnectedSuppliers(params?: {
  search?: string;
  status?: "all" | "active" | "inactive";
  category?: string;
}) {
  return useQuery(
    orpc.shopOwner.getConnectedSuppliers.queryOptions({
      input: {
        search: params?.search || undefined,
        status: params?.status ?? "all",
        category: params?.category || undefined,
      },
      staleTime: 1000 * 30,
    }),
  );
}

/** Full supplier detail profile */
export function useSupplierDetail(warehouseId: string) {
  return useQuery(
    orpc.shopOwner.getSupplierDetail.queryOptions({
      input: { warehouseId },
      staleTime: 1000 * 30,
    }),
  );
}

/** Full detail profile for a platform-connected supplier */
export function useConnectedSupplierDetail(warehouseId: string) {
  return useQuery(
    orpc.shopOwner.getConnectedSupplierDetail.queryOptions({
      input: { warehouseId },
      staleTime: 1000 * 30,
    }),
  );
}

/** Dashboard summary stats */
export function useDashboardStats(options?: { enabled?: boolean }) {
  return useQuery(
    orpc.shopOwner.getDashboardStats.queryOptions({
      input: undefined,
      enabled: options?.enabled ?? true,
      retry: false,
      staleTime: 1000 * 60,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// MUTATION HOOKS
// ────────────────────────────────────────────────────────────────

/** Update retail price for an inventory item */
export function useUpdateRetailPrice() {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.shopOwner.updateRetailPrice.mutationOptions({
      onSuccess: () => {
        // Invalidate retail products and inventory caches
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyRetailProducts"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyInventory"]],
        });
      },
    }),
  );
}

/** Update shop branding and operating hours */
export function useUpdateShopProfile() {
  return useMutation({
    ...orpc.shopOwner.updateShopProfile.mutationOptions(),
    onSuccess: () => {
      toast.success("Shop profile updated!");
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateBusinessInformation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...orpc.shopOwner.updateBusinessInformation.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.sellerApplication.getMyApplication.key(),
      });
      toast.success("Business information updated");
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateBusinessContactInformation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...orpc.shopOwner.updateBusinessContactInformation.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.sellerApplication.getMyApplication.key(),
      });
      toast.success("Contact information updated");
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateBusinessPlanInformation() {
  const queryClient = useQueryClient();

  return useMutation({
    ...orpc.shopOwner.updateBusinessPlanInformation.mutationOptions(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: orpc.sellerApplication.getMyApplication.key(),
      });
      toast.success("Plan information updated");
    },
    onError: (err) => toast.error(err.message),
  });
}

export function useUpdateRegistrationProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    ...orpc.shopOwner.updateRegistrationProfile.mutationOptions(),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getMyRegistrationProfile.key(),
        }),
        queryClient.invalidateQueries({
          queryKey: orpc.sellerApplication.getMyApplication.key(),
        }),
      ]);
      toast.success(result.message);
    },
    onError: (err) => toast.error(err.message),
  });
}

// ────────────────────────────────────────────────────────────────
// INCOMING B2C ORDER HOOKS
// ────────────────────────────────────────────────────────────────

/** Incoming B2C consumer orders for this shop */
export function useIncomingOrders(params?: {
  stage?: PurchaseOrderStage;
  status?:
    | "all"
    | "pending"
    | "confirmed"
    | "ready_for_dispatch"
    | "invoiced"
    | "processing"
    | "delivered"
    | "returned"
    | "cancelled";
  search?: string;
  since?: string;
  customer?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery(
    orpc.shopOwner.getIncomingOrders.queryOptions({
      input: {
        status: params?.status ?? "all",
        stage: params?.stage,
        search: params?.search,
        since: params?.since,
        customer: params?.customer,
        page: params?.page ?? 1,
        limit: params?.limit ?? 30,
      },
      staleTime: 1000 * 30,
    }),
  );
}

function invalidateIncomingOrderQueries(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getIncomingOrders.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getIncomingOrderById.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getDashboardStats.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getRetailDeliverymen.key(),
    }),
  ]);
}

export function useConfirmIncomingOrder() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.confirmIncomingOrder.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

/** Accept, whole or with smaller quantities, as the wholesaler does. */
export function useAcceptIncomingOrder() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.acceptIncomingOrder.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

export function useRejectIncomingOrder() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.rejectIncomingOrder.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

export function useCreateIncomingOrderInvoice() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.createIncomingOrderInvoice.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useConfigureIncomingOrderFulfillment() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.configureIncomingOrderFulfillment.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useVerifyIncomingSelfPickup() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.verifyIncomingSelfPickup.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

/** The owner's own Order Complete, no rider (client 2026-12-18). */
export function useCompleteIncomingInvoice() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.completeIncomingInvoice.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

/** Cancel Invoice: the undelivered invoice becomes a full return. */
export function useCancelIncomingInvoice() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.cancelIncomingInvoice.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useCreateIncomingDeliveryGroup() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.createIncomingDeliveryGroup.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

export function useAssignIncomingDeliveryman() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.assignIncomingDeliveryman.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

export function useRetryIncomingDelivery() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.retryIncomingDelivery.mutationOptions({
      onSuccess: () => invalidateIncomingOrderQueries(queryClient),
    }),
  );
}

export function useRetailDeliverymen() {
  return useQuery(
    orpc.shopOwner.getRetailDeliverymen.queryOptions({
      staleTime: 1000 * 30,
    }),
  );
}

export function useIncomingOrderDetail(orderId: number) {
  return useQuery(
    orpc.shopOwner.getIncomingOrderById.queryOptions({
      input: { orderId },
      enabled: Number.isFinite(orderId),
      staleTime: 1000 * 20,
    }),
  );
}

/** The Delivery page: invoiced consumer orders and where each one is. */
export function useDeliveryOrders(
  input: Parameters<typeof orpc.shopOwner.getDeliveryOrders.call>[0],
) {
  return useQuery(
    orpc.shopOwner.getDeliveryOrders.queryOptions({
      input,
      placeholderData: keepPreviousData,
      staleTime: 1000 * 15,
    }),
  );
}

export function useDeliveryOrder(orderId: number) {
  return useQuery(
    orpc.shopOwner.getDeliveryOrder.queryOptions({
      input: { orderId },
      enabled: Number.isFinite(orderId),
      staleTime: 1000 * 15,
    }),
  );
}

export function useAssignDeliveryOrder() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.assignDeliveryOrder.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useSaveDeliveryNotes() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.saveDeliveryNotes.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getDeliveryOrder.key(),
        }),
    }),
  );
}

export function useRetailAssignmentOverview() {
  return useQuery(
    orpc.shopOwner.getRetailAssignmentOverview.queryOptions({
      staleTime: 1000 * 15,
    }),
  );
}

export function useCreateRetailDeliveryman() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.createRetailDeliveryman.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.shopOwner.getRetailDeliverymen.key(),
        });
      },
    }),
  );
}

function invalidateRetailFulfillmentQueries(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  return Promise.all([
    invalidateIncomingOrderQueries(queryClient),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getDeliveryOrders.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getDeliveryOrder.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getRetailAssignmentOverview.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.deliveryman.getGroups.key(),
    }),
    // A delivered invoice reaches Sales, a cancelled one Sales Returns.
    queryClient.invalidateQueries({
      queryKey: orpc.retailerPos.listSales.key(),
    }),
    queryClient.invalidateQueries({
      queryKey: orpc.shopOwner.getOwnerReturns.key(),
    }),
  ]);
}

export function useAssignRetailDeliveryman() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.deliveryman.assignDeliveryman.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useUpdateRetailDeliveryman() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.updateRetailDeliveryman.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useToggleRetailDeliverymanBan() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.toggleRetailDeliverymanBan.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

export function useResetRetailDeliverymanPassword() {
  return useMutation(
    orpc.shopOwner.resetRetailDeliverymanPassword.mutationOptions(),
  );
}

export function useDeleteRetailDeliveryman() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.shopOwner.deleteRetailDeliveryman.mutationOptions({
      onSuccess: () => invalidateRetailFulfillmentQueries(queryClient),
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// OPEN ORDER HOOKS
// ────────────────────────────────────────────────────────────────

/** Available open order broadcasts for this shop */
export function useOpenOrderPool(options?: {
  enabled?: boolean;
  refetchInterval?: number | false;
}) {
  return useQuery(
    orpc.shopOwner.getOpenOrderPool.queryOptions({
      enabled: options?.enabled ?? true,
      retry: false,
      staleTime: 1000 * 5,
      refetchInterval: options?.refetchInterval ?? 1000 * 10,
    }),
  );
}

export function useOpenOrderHistory() {
  return useQuery(
    orpc.shopOwner.getOpenOrderHistory.queryOptions({
      staleTime: 1000 * 15,
      refetchInterval: 1000 * 30,
    }),
  );
}

/** Submit a bid offer */
export function useSubmitOffer() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.shopOwner.submitOffer.mutationOptions(),
    onSuccess: () => {
      toast.success("Offer submitted!");
      qc.invalidateQueries({ queryKey: orpc.shopOwner.getOpenOrderPool.key() });
    },
    onError: (err) => toast.error(err.message),
  });
}

/** Withdraw an offer before the shared deadline. */
export function useWithdrawOpenOrder() {
  const qc = useQueryClient();
  return useMutation({
    ...orpc.shopOwner.withdrawOpenOrder.mutationOptions(),
    onSuccess: () => {
      toast.info("Offer withdrawn and stock released.");
      qc.invalidateQueries({ queryKey: orpc.shopOwner.getOpenOrderPool.key() });
      qc.invalidateQueries({
        queryKey: orpc.shopOwner.getOpenOrderHistory.key(),
      });
    },
    onError: (err) => toast.error(err.message),
  });
}

// ────────────────────────────────────────────────────────────────
// STOCK MANAGEMENT HOOKS
// ────────────────────────────────────────────────────────────────

/** Search shop products for stock entry (with current stock info) */
export function useShopProductsForStock(search?: string) {
  return useQuery(
    orpc.shopOwner.getShopProductsForStock.queryOptions({
      input: { search: search || undefined, limit: 30 },
      staleTime: 1000 * 60,
    }),
  );
}

/** Add stock to one or more inventory variants */
export function useAddShopStock() {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.shopOwner.addShopStock.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyRetailProducts"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyInventory"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getShopProductsForStock"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyStorePreview"]],
        });
      },
    }),
  );
}

/** Suppliers owned by the current business for manual purchase entry. */
export function useManualPurchaseSuppliers() {
  return useQuery(
    orpc.purchase.getSuppliers.queryOptions({
      input: {},
      staleTime: 1000 * 60,
    }),
  );
}

/** Cash and bank accounts available to fund a manual purchase. */
export function useManualPurchasePaymentAccounts() {
  return useQuery(
    orpc.finance.getPaymentAccounts.queryOptions({
      input: {},
      staleTime: 1000 * 30,
    }),
  );
}

export function useSaveManualPurchaseDraft() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.purchase.saveManualDraft.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.purchase.listManual.key(),
        });
      },
    }),
  );
}

export function useConfirmManualPurchase() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.purchase.confirmManual.mutationOptions({
      onSuccess: () => {
        for (const queryKey of [
          orpc.purchase.listManual.key(),
          [["shopOwner", "getMyRetailProducts"]],
          [["shopOwner", "getMyInventory"]],
          [["shopOwner", "getShopProductsForStock"]],
          [["shopOwner", "getPurchaseReport"]],
          [["shopOwner", "getAccountsPayableReport"]],
          orpc.finance.getPaymentAccounts.key(),
        ]) {
          queryClient.invalidateQueries({ queryKey });
        }
      },
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// STOCK ADJUSTMENT HOOKS
// ────────────────────────────────────────────────────────────────

/** Search shop variants for stock adjustment product picker */
export function useSearchShopVariantsForAdjustment(search?: string) {
  return useQuery(
    orpc.shopOwner.searchShopVariantsForAdjustment.queryOptions({
      input: { search: search || undefined, limit: 20 },
      staleTime: 1000 * 60,
    }),
  );
}

/** Create a stock adjustment (auto-submitted, applies to inventory) */
export function useCreateShopAdjustment() {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.shopOwner.createShopAdjustment.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyRetailProducts"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyInventory"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getShopProductsForStock"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getShopAdjustments"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyStorePreview"]],
        });
      },
    }),
  );
}

/** List shop adjustment history (paginated) */
export function useShopAdjustments(params?: {
  search?: string;
  adjustmentType?: string;
  page?: number;
}) {
  return useQuery(
    orpc.shopOwner.getShopAdjustments.queryOptions({
      input: {
        search: params?.search || undefined,
        adjustmentType: params?.adjustmentType as any,
        page: params?.page ?? 1,
        pageSize: 30,
      },
      staleTime: 1000 * 30,
    }),
  );
}

// ────────────────────────────────────────────────────────────────
// DAMAGE MANAGEMENT HOOKS
// ────────────────────────────────────────────────────────────────

/** Create a damage entry (deducts inventory, calculates loss) */
export function useCreateDamageEntry() {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.shopOwner.createDamageEntry.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyRetailProducts"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyInventory"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getDamageEntries"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getDamageSummary"]],
        });
        queryClient.invalidateQueries({
          queryKey: [["shopOwner", "getMyStorePreview"]],
        });
      },
    }),
  );
}

/** List damage entries (paginated) */
export function useDamageEntries(params?: {
  search?: string;
  damageType?: string;
  page?: number;
}) {
  return useQuery(
    orpc.shopOwner.getDamageEntries.queryOptions({
      input: {
        search: params?.search || undefined,
        damageType: params?.damageType as any,
        page: params?.page ?? 1,
        pageSize: 30,
      },
      staleTime: 1000 * 30,
    }),
  );
}

/** Get single damage entry detail */
export function useDamageEntryDetail(id: number) {
  return useQuery(
    orpc.shopOwner.getDamageEntryDetail.queryOptions({
      input: { id },
      staleTime: 1000 * 60,
    }),
  );
}

/** KPI summary for damage management */
export function useDamageSummary() {
  return useQuery(
    orpc.shopOwner.getDamageSummary.queryOptions({
      input: undefined,
      staleTime: 1000 * 60 * 2,
    }),
  );
}
