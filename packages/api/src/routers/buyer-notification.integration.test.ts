import { expect, test } from "bun:test";

/**
 * Runs against a real database, inside a transaction that is rolled back:
 * RUN_BUYER_NOTIFICATION_DB_TEST=1 bun test --env-file apps/server/.env.localdb <this file>
 */
const run = process.env.RUN_BUYER_NOTIFICATION_DB_TEST === "1" ? test : test.skip;

run("each step of a consumer's order leaves one notification", async () => {
  const { db } = await import("@bikalpo-project/db");
  const { buyerNotification, invoice, openOrderBid, order, user } =
    await import("@bikalpo-project/db/schema");
  const { asc, eq } = await import("drizzle-orm");
  const rollback = new Error("rollback");
  const now = new Date();
  let serial = 0;

  await db
    .transaction(async (tx) => {
      const [buyer, shop] = [
        { id: "notification-test-buyer" },
        { id: "notification-test-shop" },
      ];
      await tx.insert(user).values(
        [buyer, shop].map(({ id }) => ({
          id,
          name: id,
          email: `${id}@example.test`,
        })),
      );

      type Values = Partial<typeof order.$inferInsert>;
      const place = async (values: Values = {}) => {
        serial += 1;
        const [row] = await tx
          .insert(order)
          .values({
            orderNumber: `NOTIFICATION-TEST-${serial}`,
            userId: buyer.id,
            shopId: shop.id,
            subtotal: "100",
            total: "100",
            shippingName: "Buyer",
            shippingPhone: "0",
            shippingAddress: "Dhaka",
            shippingCity: "Dhaka",
            ...values,
          })
          .returning({ id: order.id });
        return row!.id;
      };
      const move = (id: number, values: Values) =>
        tx.update(order).set(values).where(eq(order.id, id));
      const typesOf = async (id: number) =>
        (
          await tx
            .select({ type: buyerNotification.type })
            .from(buyerNotification)
            .where(eq(buyerNotification.orderId, id))
            .orderBy(asc(buyerNotification.id))
        ).map((row) => row.type);

      const delivered = await place();
      await move(delivered, { status: "ready_for_dispatch" });
      await move(delivered, { status: "invoiced" });
      await move(delivered, { status: "processing", shippedAt: now });
      await move(delivered, { status: "delivered" });
      // Paying later changes the order, not its step.
      await move(delivered, { status: "delivered", paidAmount: "100" });
      expect(await typesOf(delivered)).toEqual([
        "order_placed",
        "order_accepted",
        "out_for_delivery",
        "order_delivered",
      ]);

      const changed = await place();
      await move(changed, {
        status: "ready_for_dispatch",
        modifiedByWarehouseAt: now,
      });
      // As cancelling an invoiced order does it.
      await move(changed, { status: "returned" });
      await move(changed, { status: "cancelled", cancelKind: "cancel_order" });
      expect(await typesOf(changed)).toEqual([
        "order_placed",
        "order_changed",
        "order_cancelled",
      ]);

      const rejected = await place();
      await move(rejected, { status: "cancelled", cancelKind: "rejected" });
      expect(await typesOf(rejected)).toEqual(["order_placed", "order_rejected"]);

      const pickup = await place();
      const [bill] = await tx
        .insert(invoice)
        .values({
          invoiceNumber: "NOTIFICATION-TEST",
          orderId: pickup,
          customerId: buyer.id,
          subtotal: "100",
          grandTotal: "100",
        } as never)
        .returning({ id: invoice.id });
      await tx
        .update(invoice)
        .set({ fulfillmentMode: "self_pickup", completionOtp: "1234" })
        .where(eq(invoice.id, bill!.id));
      expect(await typesOf(pickup)).toEqual(["order_placed", "ready_for_pickup"]);

      const request = { isOpenOrder: true, shopId: null } as const;
      const open = await place({ ...request, status: "matching_shop" });
      const [bid] = await tx
        .insert(openOrderBid)
        .values({ subOrderId: open, shopId: shop.id })
        .returning({ id: openOrderBid.id });
      await tx
        .update(openOrderBid)
        .set({ status: "submitted" })
        .where(eq(openOrderBid.id, bid!.id));
      await move(open, { status: "negotiating" });
      await move(open, { status: "confirmed", shopId: shop.id });
      expect(await typesOf(open)).toEqual([
        "open_order_sent",
        "offer_received",
        "order_accepted",
      ]);

      for (const [openOrderOutcome, type] of [
        ["no_offers", "no_offers"],
        ["selection_expired", "offers_expired"],
        ["consumer_cancelled", "order_cancelled"],
      ] as const) {
        const id = await place({ ...request, status: "matching_shop" });
        await move(id, { status: "cancelled", openOrderOutcome });
        expect(await typesOf(id)).toEqual(["open_order_sent", type]);
      }

      // Not the consumer's bell: a business order, and a counter sale.
      expect(await typesOf(await place({ orderType: "b2b" }))).toEqual([]);
      expect(await typesOf(await place({ status: "delivered" }))).toEqual([]);
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
});
