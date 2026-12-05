"use client";

import { useParams } from "next/navigation";
import { RetailerPurchaseOrderDetail } from "@/components/features/purchases/retailer-purchase-order-detail";

/** Purchase Order Details (client document, 2026-12). */
export default function PurchaseOrderDetailPage() {
  const params = useParams();
  return (
    <RetailerPurchaseOrderDetail
      orderId={Number(params.id)}
      backHref="/dashboard/orders"
    />
  );
}
