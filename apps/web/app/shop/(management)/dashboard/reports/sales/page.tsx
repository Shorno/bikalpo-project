"use client";

import { SalesReport } from "@/components/features/reports/sales-report";
import { orpc } from "@/utils/orpc";

export default function RetailerSalesReportPage() {
  return (
    <SalesReport
      detailKey={(sale) =>
        orpc.retailerPos.getSaleDetail.queryKey({ input: sale })
      }
      loadDetail={(sale) => orpc.retailerPos.getSaleDetail.call(sale)}
    />
  );
}
