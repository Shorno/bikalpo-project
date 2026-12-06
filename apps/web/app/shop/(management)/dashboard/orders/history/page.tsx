import { PurchaseLifecycleHistory } from "@/components/features/purchases/purchase-lifecycle-history";

export default function PurchaseHistoryPage() {
  return (
    <PurchaseLifecycleHistory
      detailBase="/dashboard/orders/history"
      description="Review permanent purchase, receipt, supplier payment, and accounting records." />
  );
}
