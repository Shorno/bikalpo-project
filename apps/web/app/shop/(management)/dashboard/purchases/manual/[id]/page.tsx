"use client";

import { useParams } from "next/navigation";
import { ManualPurchaseDetailView } from "@/components/features/purchases/manual-purchase-detail-view";

/** One manual purchase for a retailer, laid out like Purchase Order Details. */
export default function ManualPurchaseDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <ManualPurchaseDetailView portal="shop" purchaseId={Number(params.id)} />
  );
}
