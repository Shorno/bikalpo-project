import assert from "node:assert/strict";
import { test } from "node:test";

type ProcedureLike = {
  "~orpc": {
    handler(args: { context: unknown; input: unknown }): Promise<unknown>;
  };
};

/** Reads the database it is pointed at and changes nothing. */
test(
  "a buyer's Payable shows what the wholesaler's Receivable says it owes",
  { skip: process.env.SUPPLIER_PAYABLES_DB_TEST !== "1", timeout: 30_000 },
  async () => {
    const [{ db }, { order }, { eq }, { customerPagesRouter }, helper] =
      await Promise.all([
        import("@bikalpo-project/db"),
        import("@bikalpo-project/db/schema"),
        import("drizzle-orm"),
        import("../customer-pages"),
        import("./supplier-payables"),
      ]);
    const pairs = await db
      .selectDistinct({ buyerId: order.userId, sellerId: order.warehouseId })
      .from(order)
      .where(eq(order.orderType, "b2b"));

    const owed = new Map<string, number>();
    for (const sellerId of new Set(pairs.map((row) => row.sellerId))) {
      if (!sellerId) continue;
      const result = (await (
        customerPagesRouter.receivables as unknown as ProcedureLike
      )["~orpc"].handler({
        context: { session: { user: { id: sellerId, role: "warehouse" } } },
        input: {},
      })) as {
        customers: Array<{
          key: string;
          bills: Array<{ kind: string; due: number }>;
        }>;
      };
      for (const customer of result.customers) {
        // Counter sales are not platform orders.
        const due = customer.bills
          .filter((bill) => bill.kind === "invoice")
          .reduce((sum, bill) => sum + bill.due, 0);
        owed.set(`${customer.key}|${sellerId}`, due);
      }
    }

    let compared = 0;
    for (const buyerId of new Set(pairs.map((row) => row.buyerId))) {
      const payables = await helper.platformPayables(buyerId);
      for (const { sellerId } of pairs.filter(
        (row) => row.buyerId === buyerId,
      )) {
        const mine = payables.find((row) => row.id === sellerId);
        assert.equal(
          (mine?.due ?? 0).toFixed(2),
          (owed.get(`user:${buyerId}|${sellerId}`) ?? 0).toFixed(2),
        );
        assert.equal(
          (mine?.orders ?? [])
            .reduce((sum, item) => sum + item.due, 0)
            .toFixed(2),
          (mine?.due ?? 0).toFixed(2),
        );
        compared += 1;
      }
    }
    assert.ok(compared > 0, "the database has a wholesaler order to compare");
  },
);
