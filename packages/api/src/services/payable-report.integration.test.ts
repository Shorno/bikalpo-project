import assert from "node:assert/strict";
import { test } from "node:test";

/** Reads the database it is pointed at and changes nothing. */
test(
  "Outstanding is what Finance > Payable says is owed, supplier by supplier",
  { skip: process.env.PAYABLE_REPORT_DB_TEST !== "1", timeout: 30_000 },
  async () => {
    const [{ db }, { supplier, user }, { and, eq, gt, inArray }, ...rest] =
      await Promise.all([
        import("@bikalpo-project/db"),
        import("@bikalpo-project/db/schema"),
        import("drizzle-orm"),
        import("./payable-report"),
        import("./report-figures"),
        import("../routers/helpers/supplier-payables"),
      ]);
    const [{ payableReport }, { billTotals }, { platformPayables }] = rest;
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(inArray(user.role, ["shop_owner", "warehouse"]));

    let compared = 0;
    for (const { id, role } of owners) {
      const [rows, connected, manual] = await Promise.all([
        payableReport(
          {
            ownerId: id,
            ownerType: role === "warehouse" ? "warehouse" : "shop",
          },
          { startDate: "2020-01-01", endDate: "2035-12-31" },
        ),
        platformPayables(id),
        db
          .select({ id: supplier.id, due: supplier.currentPayable })
          .from(supplier)
          .where(
            and(eq(supplier.addedBy, id), gt(supplier.currentPayable, "0")),
          ),
      ]);
      const expected = new Map([
        ...connected.map((row) => [`user:${row.id}`, row.due] as const),
        ...manual.map((row) => [`supplier:${row.id}`, Number(row.due)] as const),
      ]);
      const found = new Map<string, number>();
      for (const row of rows) {
        assert.ok(row.due <= row.total, `${row.number} owes more than its bill`);
        if (row.due > 0) {
          found.set(
            row.supplierKey,
            (found.get(row.supplierKey) ?? 0) + row.due,
          );
        }
      }
      const show = (dues: Map<string, number>) =>
        Object.fromEntries(
          [...dues].sort().map(([key, due]) => [key, due.toFixed(2)]),
        );
      assert.deepEqual(show(found), show(expected));
      const totals = billTotals(rows);
      assert.equal(totals.count, rows.length);
      compared += rows.length;
    }
    assert.ok(compared > 0, "the database has a bill to compare");
  },
);
