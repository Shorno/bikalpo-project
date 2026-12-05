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
  description: string;
  /** Order detail pages live at `${detailBase}/${id}`. */
  detailBase: string;
  createPurchaseHref: string;
  paySupplierHref: string;
  addSupplierHref: string;
};

export const RETAILER_PURCHASE_ORDERS: PurchaseOrderSource = {
  useList: usePurchaseOrderList,
  useOverview: usePurchaseOverview,
  title: "Purchase Orders",
  description: "Orders you placed with wholesalers, and where each one stands.",
  detailBase: "/dashboard/orders",
  createPurchaseHref: "/dashboard/order-from-warehouse",
  paySupplierHref: "/dashboard/finance/payable",
  addSupplierHref: "/dashboard/suppliers",
};

const WH = "/warehouse/dashboard";

export const WHOLESALER_PURCHASE_ORDERS: PurchaseOrderSource = {
  useList: useWarehousePurchaseOrderList,
  useOverview: useWarehousePurchaseOverview,
  title: "Purchase Orders",
  description:
    "Orders you placed with your suppliers, and where each one stands.",
  detailBase: `${WH}/purchases`,
  createPurchaseHref: `${WH}/suppliers`,
  paySupplierHref: `${WH}/finance/payable`,
  addSupplierHref: `${WH}/suppliers`,
};
