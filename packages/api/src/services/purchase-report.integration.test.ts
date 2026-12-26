import assert from "node:assert/strict";
import { test } from "node:test";

/** Reads the database it is pointed at and changes nothing. */
test(
  "Net Purchase is what came into the stock, less Daybook and Add Stock",
  { skip: process.env.PURCHASE_REPORT_DB_TEST !== "1", timeout: 30_000 },
  async () => {
    const [{ db }, schema, drizzle, stock, report, figures] =
      await Promise.all([
        import("@bikalpo-project/db"),
        import("@bikalpo-project/db/schema"),
        import("drizzle-orm"),
        import("./stock-cost"),
        import("./purchase-report"),
        import("./report-figures"),
      ]);
    const { and, eq, inArray } = drizzle;
    const { financialLedger, stockEntry, user } = schema;
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(inArray(user.role, ["shop_owner", "warehouse"]));

    let compared = 0;
    for (const { id, role } of owners) {
      const owner = {
        ownerId: id,
        ownerType: role === "warehouse" ? "warehouse" : "shop",
      } as const;
      const [costs, rows, daybook, added] = await Promise.all([
        stock.stockCosts(owner),
        report.purchaseReport(owner, {
          startDate: "2020-01-01",
          endDate: "2035-12-31",
        }),
        // Create Purchase in the Daybook makes no purchase order.
        db
          .select({ amount: financialLedger.amount })
          .from(financialLedger)
          .where(
            and(
              eq(financialLedger.ownerId, id),
              eq(financialLedger.ownerType, owner.ownerType),
              inArray(financialLedger.entryType, [
                "purchase_cash",
                "purchase_credit",
              ]),
              eq(financialLedger.referenceType, "adjustment"),
            ),
          ),
        // Add Stock is not bought from anyone.
        db
          .select({ amount: stockEntry.totalCost })
          .from(stockEntry)
          .where(eq(stockEntry.warehouseId, id)),
      ]);
      const typed = [...daybook, ...added].reduce(
        (sum, row) => sum + Number(row.amount),
        0,
      );
      const received = costs.purchases.reduce((sum, row) => sum + row.amount, 0);
      const sold = costs.costs.reduce((sum, row) => sum + row.amount, 0);
      assert.ok(received - sold >= -0.005, "no stock below zero");
      assert.equal(
        figures.reportTotals(rows).net.toFixed(2),
        (received - typed).toFixed(2),
      );
      // One row per purchase order.
      assert.equal(
        new Set(rows.map((row) => `${row.kind}:${row.id}`)).size,
        rows.length,
      );
      compared += rows.length;
    }
    assert.ok(compared > 0, "the database has a purchase to compare");
  },
);
