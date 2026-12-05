"use client";

import { useParams } from "next/navigation";
import { WholesalerPurchaseOrderDetail } from "@/components/features/purchases/wholesaler-purchase-order-detail";

/** Purchase Order Details for a wholesaler (client document, 2026-12). */
export default function WarehousePurchaseOrderDetailPage() {
  const params = useParams();
  return (
    <WholesalerPurchaseOrderDetail
      orderId={Number(params.id)}
      backHref="/warehouse/dashboard/purchases"
    />
  );
}
