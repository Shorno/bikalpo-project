"use client";

import {
  type SaleRow,
  type SalesListInput,
  SalesPage,
} from "@/components/features/sales/sales-page";
import { orpc } from "@/utils/orpc";

const TYPES = [
  { id: "pos", name: "POS" },
  { id: "order", name: "Order" },
];

const STATUS_LABELS: Record<string, string> = {
  completed: "Completed",
  due: "Due",
  cancelled: "Cancelled",
};

/** First day of the picked range as YYYY-MM-DD; a week starts on Sunday. */
function rangeStart(range: string) {
  const now = new Date();
  const day =
    range === "today"
      ? now.getDate()
      : range === "this_week"
        ? now.getDate() - now.getDay()
        : range === "this_month"
          ? 1
          : null;
  if (day === null) return undefined;
  const start = new Date(now.getFullYear(), now.getMonth(), day);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${start.getFullYear()}-${two(start.getMonth() + 1)}-${two(start.getDate())}`;
}

function listInput({ type, dateRange, ...input }: SalesListInput) {
  return {
    ...input,
    // The shop's orders are its online orders.
    source: type === "order" ? ("online" as const) : (type as "all" | "pos"),
    dateFrom: rangeStart(dateRange),
  };
}

type RetailerRow = Awaited<
  ReturnType<typeof orpc.retailerPos.listSales.call>
>["rows"][number];

function saleRow(row: RetailerRow): SaleRow {
  return {
    key: row.key,
    kind: row.kind === "pos" ? "pos" : "invoice",
    id: row.id,
    invoiceNumber: row.invoiceNo,
    date: row.date,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    typeLabel: row.kind === "pos" ? "POS" : "Order",
    itemCount: row.itemCount,
    total: row.total,
    paid: row.paid,
    due: row.due,
    statusLabel: STATUS_LABELS[row.status] ?? row.status,
  };
}

/** The wholesaler's Sales page on the shop's own sales (user 2026-12-23). */
export default function RetailerSalesPage() {
  return (
    <SalesPage
      posHref="/dashboard/pos"
      typeOptions={TYPES}
      exportName="shop-sales"
      listKey={(input) =>
        orpc.retailerPos.listSales.queryKey({ input: listInput(input) })
      }
      loadList={async (input) => {
        const data = await orpc.retailerPos.listSales.call(listInput(input));
        return {
          rows: data.rows.map(saleRow),
          exportRows: data.exportRows.map(saleRow),
          totalCount: data.pagination.total,
          totalPages: data.pagination.pages,
        };
      }}
      overviewKey={(period) =>
        orpc.retailerPos.getSalesOverview.queryKey({ input: { period } })
      }
      loadOverview={(period) =>
        orpc.retailerPos.getSalesOverview.call({ period })
      }
      detailKey={(sale) =>
        orpc.retailerPos.getSaleDetail.queryKey({ input: sale })
      }
      loadDetail={(sale) => orpc.retailerPos.getSaleDetail.call(sale)}
    />
  );
}
