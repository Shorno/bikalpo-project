import {
  usePurchaseOrderList,
  usePurchaseOverview,
} from "@/hooks/use-shop-owner-api";
import {
  useWarehousePurchaseOrderList,
  useWarehousePurchaseOverview,
} from "@/hooks/use-warehouse-purchase-orders";

/** Where a Purchase Orders page gets its data and links. */
export type PurchaseOrderSource = {
  useList: typeof usePurchaseOrderList;
  useOverview: typeof usePurchaseOverview;
  title: string;
  /** Order detail pages live at `${detailBase}/${id}`. */
  detailBase: string;
  /** Quick actions (client 2026-12-09): Purchase opens the manual purchase,
   * Pay the supplier payment page, Supplier the list of suppliers. */
  createPurchaseHref: string;
  paySupplierHref: string;
  addSupplierHref: string;
};

export const RETAILER_PURCHASE_ORDERS: PurchaseOrderSource = {
  useList: usePurchaseOrderList,
  useOverview: usePurchaseOverview,
  title: "Purchase Orders",
  detailBase: "/dashboard/orders",
  createPurchaseHref: "/dashboard/stock/add",
  paySupplierHref: "/dashboard/finance/payable",
  addSupplierHref: "/dashboard/warehouses",
};

const WH = "/warehouse/dashboard";

export const WHOLESALER_PURCHASE_ORDERS: PurchaseOrderSource = {
  useList: useWarehousePurchaseOrderList,
  useOverview: useWarehousePurchaseOverview,
  title: "Purchase Orders",
  detailBase: `${WH}/purchases`,
  createPurchaseHref: `${WH}/quick-purchase`,
  paySupplierHref: `${WH}/finance/payable`,
  addSupplierHref: `${WH}/suppliers`,
};
