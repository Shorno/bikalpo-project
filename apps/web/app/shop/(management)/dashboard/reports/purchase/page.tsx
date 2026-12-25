import { PurchaseReport } from "@/components/features/reports/purchase-report";

export default function RetailerPurchaseReportPage() {
  return (
    <PurchaseReport
      orderBase="/dashboard/orders"
      manualBase="/dashboard/purchases/manual"
    />
  );
}
