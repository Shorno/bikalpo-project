"use client";

import { SalesReport } from "@/components/features/reports/sales-report";
import { orpc } from "@/utils/orpc";

export default function WholesalerSalesReportPage() {
  return (
    <SalesReport
      detailKey={(sale) => ["warehouseSales", "detail", sale]}
      loadDetail={(sale) => orpc.warehouseSales.getSaleDetail.call(sale)}
    />
  );
}
