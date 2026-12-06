"use client";

import { useParams } from "next/navigation";
import { PurchaseHistoryDetail } from "@/components/features/purchases/purchase-history-detail";

/** One purchase from a wholesaler's Purchase History (client, 2026-12-04). */
export default function WarehousePurchaseHistoryDetailPage() {
  const params = useParams();
  return (
    <PurchaseHistoryDetail
      orderId={Number(params.id)}
      backHref="/warehouse/dashboard/purchase-history"
    />
  );
}
