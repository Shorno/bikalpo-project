"use client";

import { useParams } from "next/navigation";
import { PurchaseOrderDetailView } from "@/components/features/purchases/purchase-order-detail-view";

/** Purchase Order Details (client document, 2026-12). */
export default function PurchaseOrderDetailPage() {
  const params = useParams();
  return (
    <PurchaseOrderDetailView
      orderId={Number(params.id)}
      backHref="/dashboard/orders"
    />
  );
}
