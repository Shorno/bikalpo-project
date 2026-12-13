"use client";

import { useParams } from "next/navigation";
import { ManualPurchaseDetailView } from "@/components/features/purchases/manual-purchase-detail-view";

/**
 * One manual purchase for a wholesaler (opened from a supplier's Purchase
 * History), laid out like Purchase Order Details.
 */
export default function WarehouseManualPurchaseDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <ManualPurchaseDetailView
      portal="warehouse"
      purchaseId={Number(params.id)}
    />
  );
}
