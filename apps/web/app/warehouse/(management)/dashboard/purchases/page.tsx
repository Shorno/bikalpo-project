"use client";

import { PurchaseOrderListView } from "@/components/features/purchases/purchase-order-list-view";
import { WHOLESALER_PURCHASE_ORDERS } from "@/components/features/purchases/purchase-order-sources";

/** The wholesaler's purchase orders to its suppliers (client document, 2026-12). */
export default function WarehousePurchaseOrdersPage() {
  return <PurchaseOrderListView source={WHOLESALER_PURCHASE_ORDERS} />;
}
