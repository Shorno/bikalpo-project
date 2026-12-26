import assert from "node:assert/strict";
import { test } from "node:test";

type ProcedureLike = {
  "~orpc": {
    handler(args: { context: unknown; input: unknown }): Promise<unknown>;
  };
};

/** Reads the database it is pointed at and changes nothing. */
test(
  "Outstanding is what Finance > Receivable says each customer owes",
  { skip: process.env.RECEIVABLE_REPORT_DB_TEST !== "1", timeout: 60_000 },
  async () => {
    const [{ db }, { user }, { inArray }, pages, report] = await Promise.all([
      import("@bikalpo-project/db"),
      import("@bikalpo-project/db/schema"),
      import("drizzle-orm"),
      import("../routers/customer-pages"),
      import("./receivable-report"),
    ]);
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(inArray(user.role, ["shop_owner", "warehouse"]));

    let compared = 0;
    for (const { id, role } of owners) {
      const page = (await (
        pages.customerPagesRouter.receivables as unknown as ProcedureLike
      )["~orpc"].handler({
        context: { session: { user: { id, role } } },
        input: {},
      })) as { customers: Array<{ key: string; due: number }> };
      const rows = await report.receivableReport(
        {
          ownerId: id,
          ownerType: role === "warehouse" ? "warehouse" : "shop",
        },
        { startDate: "2020-01-01", endDate: "2035-12-31" },
      );
      const found = new Map<string, number>();
      for (const row of rows) {
        assert.ok(row.due <= row.total, `${row.number} owes more than itself`);
        if (row.due > 0) {
          found.set(
            row.customerKey,
            (found.get(row.customerKey) ?? 0) + row.due,
          );
        }
      }
      const show = (dues: Array<[string, number]>) =>
        Object.fromEntries(
          dues.sort().map(([key, due]) => [key, due.toFixed(2)]),
        );
      assert.deepEqual(
        show([...found]),
        show(page.customers.map((row) => [row.key, row.due])),
      );
      compared += rows.length;
    }
    assert.ok(compared > 0, "the database has an invoice to compare");
  },
);
