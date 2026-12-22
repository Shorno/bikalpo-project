"use client";

import { SalesPage } from "@/components/features/sales/sales-page";
import { orpc } from "@/utils/orpc";

const TYPES = [
  { id: "pos", name: "POS" },
  { id: "order", name: "Order" },
  { id: "salesman", name: "Salesman" },
];

export default function WarehouseSalesPage() {
  return (
    <SalesPage
      posHref="/warehouse/dashboard/pos"
      typeOptions={TYPES}
      exportName="warehouse-sales"
      listKey={(input) => ["warehouseSales", "listSales", input]}
      loadList={async ({ type, ...input }) => {
        const data = await orpc.warehouseSales.listSales.call({
          ...input,
          type: type as "all" | "pos" | "order" | "salesman",
        });
        return {
          rows: data.rows,
          exportRows: data.exportRows,
          totalCount: data.pagination.totalCount,
          totalPages: data.pagination.totalPages,
        };
      }}
      detailKey={(sale) => ["warehouseSales", "detail", sale]}
      loadDetail={(sale) => orpc.warehouseSales.getSaleDetail.call(sale)}
    />
  );
}
