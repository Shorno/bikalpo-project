import { PurchaseReport } from "@/components/features/reports/purchase-report";

export default function WholesalerPurchaseReportPage() {
  return (
    <PurchaseReport
      orderBase="/warehouse/dashboard/purchases"
      manualBase="/warehouse/dashboard/purchases/manual"
    />
  );
}
