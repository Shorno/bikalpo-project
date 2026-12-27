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

/** Reads the database it is pointed at and changes nothing. */
test(
  "the customer's and supplier's pages show the due of Receivable and Payable",
  { skip: process.env.SUPPLIER_PAYABLES_DB_TEST !== "1", timeout: 60_000 },
  async () => {
    const [
      { db },
      { order, user },
      orm,
      { customerPagesRouter },
      helper,
      pages,
    ] = await Promise.all([
      import("@bikalpo-project/db"),
      import("@bikalpo-project/db/schema"),
      import("drizzle-orm"),
      import("../customer-pages"),
      import("./supplier-payables"),
      import("./supplier-pages"),
    ]);
    const call = (
      name: "detail" | "receivables",
      owner: object,
      input: object,
    ) =>
      (customerPagesRouter[name] as unknown as ProcedureLike)["~orpc"].handler({
        context: { session: { user: owner } },
        input,
      });

    let customers = 0;
    const owners = await db
      .select({ id: user.id, role: user.role })
      .from(user)
      .where(orm.inArray(user.role, ["shop_owner", "warehouse"]));
    for (const owner of owners) {
      const receivable = (await call("receivables", owner, {})) as {
        customers: Array<{ key: string; due: number }>;
      };
      for (const { key, due } of receivable.customers) {
        const page = (await call("detail", owner, { key })) as {
          customer: { balance: number };
          summary: { due: number };
        };
        assert.equal(page.summary.due.toFixed(2), due.toFixed(2));
        assert.equal(page.customer.balance.toFixed(2), (-due).toFixed(2));
        customers += 1;
      }
    }

    let suppliers = 0;
    const roleOf = new Map(owners.map((row) => [row.id, row.role]));
    const pairs = await db
      .selectDistinct({ buyerId: order.userId, sellerId: order.warehouseId })
      .from(order)
      .where(
        orm.and(
          orm.eq(order.orderType, "b2b"),
          orm.inArray(order.status, [
            "invoiced",
            "partially_invoiced",
            "delivered",
          ]),
        ),
      );
    for (const { buyerId, sellerId } of pairs) {
      const role = roleOf.get(buyerId);
      if (!sellerId || !role) continue;
      const page = await pages.supplierPageDetail(
        buyerId,
        { kind: "connected", id: sellerId },
        role === "warehouse" ? "warehouse" : "shop",
      );
      const payable = (await helper.platformPayables(buyerId)).find(
        (row) => row.id === sellerId,
      );
      assert.equal(
        page.supplier.payable.toFixed(2),
        (payable?.due ?? 0).toFixed(2),
      );
      suppliers += 1;
    }
    assert.ok(customers > 0 && suppliers > 0, "nothing to compare");
  },
);
