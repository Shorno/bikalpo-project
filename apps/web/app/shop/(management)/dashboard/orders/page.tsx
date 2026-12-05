"use client";

import { PurchaseOrderListView } from "@/components/features/purchases/purchase-order-list-view";
import { RETAILER_PURCHASE_ORDERS } from "@/components/features/purchases/purchase-order-sources";

/** The retailer's Purchase Orders (client document, 2026-12). */
export default function PurchaseOrdersPage() {
  return <PurchaseOrderListView source={RETAILER_PURCHASE_ORDERS} />;
}
