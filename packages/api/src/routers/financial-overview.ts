import { z } from "zod";
import { shopOrWarehousePermissionProcedure } from "../index";
import { financialOverview } from "../services/financial-overview";
import { FINANCIAL_OVERVIEW_PERIODS } from "../services/financial-overview-figures";
import { shopOrWarehouseOwnerScope } from "../shop-portal-scope";

/** Five years with its leap days. */
const MAX_RANGE_MS = 1827 * 86_400_000;

export const financialOverviewRouter = {
  get: shopOrWarehousePermissionProcedure("shop_finance", "view", "finance")
    .route({
      method: "POST",
      path: "/financial-overview",
      tags: ["Finance"],
      summary: "Income, expenses, net balance and the cash flow trend",
    })
    .input(
      z
        .object({
          period: z.enum(FINANCIAL_OVERVIEW_PERIODS),
          /** Both are needed for "custom", and only used there. */
          startDate: z.iso.date().optional(),
          endDate: z.iso.date().optional(),
        })
        .refine(
          (input) =>
            input.period !== "custom" || (input.startDate && input.endDate),
          { message: "Choose a start and an end date" },
        )
        .refine(
          (input) =>
            !input.startDate ||
            !input.endDate ||
            Math.abs(Date.parse(input.endDate) - Date.parse(input.startDate)) <=
              MAX_RANGE_MS,
          { message: "Choose five years or less" },
        ),
    )
    .handler(({ context, input }) =>
      financialOverview(
        shopOrWarehouseOwnerScope(context.session.user, "finance"),
        input,
      ),
    ),
};
