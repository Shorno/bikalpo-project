import { z } from "zod";
import { shopOrWarehousePermissionProcedure } from "../index";
import { payableReport } from "../services/payable-report";
import { profitLossReport } from "../services/profit-loss-report";
import { purchaseReport } from "../services/purchase-report";
import { receivableReport } from "../services/receivable-report";
import { salesReport } from "../services/sales-report";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

/** Five years with its leap days. */
const MAX_RANGE_MS = 1827 * 86_400_000;

const reportDates = z
  .object({ startDate: z.iso.date(), endDate: z.iso.date() })
  .refine((input) => input.startDate <= input.endDate, {
    message: "The start date must be before the end date",
  })
  .refine(
    (input) =>
      Date.parse(input.endDate) - Date.parse(input.startDate) <= MAX_RANGE_MS,
    { message: "Choose five years or less" },
  );

/** Reports of the retailer and the wholesaler, one page for both. */
export const ownerReportsRouter = {
  sales: shopOrWarehousePermissionProcedure(
    "shop_sales_report",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/reports/sales",
      tags: ["Reports"],
      summary: "Delivered invoices and POS sales with discount and return",
    })
    .input(reportDates)
    .handler(async ({ context, input }) => ({
      ...input,
      rows: await salesReport(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    })),
  purchases: shopOrWarehousePermissionProcedure(
    "shop_purchase_report",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/reports/purchases",
      tags: ["Reports"],
      summary: "Purchase orders that arrived, with discount and return",
    })
    .input(reportDates)
    .handler(async ({ context, input }) => ({
      ...input,
      rows: await purchaseReport(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    })),
  payables: shopOrWarehousePermissionProcedure(
    "shop_accounts_payable_report",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/reports/payables",
      tags: ["Reports"],
      summary: "Supplier bills with their due date, due and status",
    })
    .input(reportDates)
    .handler(async ({ context, input }) => ({
      ...input,
      rows: await payableReport(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    })),
  receivables: shopOrWarehousePermissionProcedure(
    "shop_accounts_receivable_report",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/reports/receivables",
      tags: ["Reports"],
      summary: "Customer invoices with their due date, due and status",
    })
    .input(reportDates)
    .handler(async ({ context, input }) => ({
      ...input,
      rows: await receivableReport(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    })),
  profitLoss: shopOrWarehousePermissionProcedure(
    "shop_profit_loss_report",
    "view",
    "finance",
  )
    .route({
      method: "POST",
      path: "/reports/profit-loss",
      tags: ["Reports"],
      summary: "Sales, cost, expenses and net profit, month by month",
    })
    .input(reportDates)
    .handler(async ({ context, input }) => ({
      ...input,
      months: await profitLossReport(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    })),
};
