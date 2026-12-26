import assert from "node:assert/strict";
import { test } from "node:test";

type ProcedureLike = {
  "~orpc": {
    handler(args: { context: unknown; input: unknown }): Promise<unknown>;
  };
};

/** Reads the database it is pointed at and changes nothing. */
test(
  "Every month is what the Profit & Loss Statement says for it",
  { skip: process.env.PROFIT_LOSS_REPORT_DB_TEST !== "1", timeout: 60_000 },
  async () => {
    const [{ db }, { user }, { inArray }, statement, report] =
      await Promise.all([
        import("@bikalpo-project/db"),
        import("@bikalpo-project/db/schema"),
        import("drizzle-orm"),
        import("../routers/profit-loss"),
        import("./profit-loss-report"),
      ]);
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(inArray(user.role, ["shop_owner", "warehouse"]));

    let compared = 0;
    for (const { id, role } of owners) {
      const months = await report.profitLossReport(
        { ownerId: id, ownerType: role === "warehouse" ? "warehouse" : "shop" },
        { startDate: "2026-10-01", endDate: "2026-12-31" },
      );
      for (const row of months) {
        if (row.totalSales === 0 && row.totalExpense === 0) continue;
        const [year = 0, month = 0] = row.month.split("-").map(Number);
        const pnl = (await (
          statement.profitLossRouter.getMonthlyPnL as unknown as ProcedureLike
        )["~orpc"].handler({
          context: { session: { user: { id, role } } },
          input: { year, month, reportType: "accrual" },
        })) as Record<
          "income" | "otherIncome" | "costOfGoods" | "expenses",
          { total: string }
        > & { netProfit: string };
        const show = (values: Array<number | string>) =>
          values.map((value) => Number(value).toFixed(2));
        assert.deepEqual(
          show([
            row.sales - row.salesReturn,
            row.others,
            row.purchase,
            row.otherExpenses,
            row.netProfit,
          ]),
          show([
            pnl.income.total,
            pnl.otherIncome.total,
            pnl.costOfGoods.total,
            pnl.expenses.total,
            pnl.netProfit,
          ]),
          `${id} ${row.month}`,
        );
        compared += 1;
      }
    }
    console.log(`${compared} months compared`);
  },
);
