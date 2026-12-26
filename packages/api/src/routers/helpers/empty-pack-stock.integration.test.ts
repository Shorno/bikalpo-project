import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { db } from "@bikalpo-project/db";
import {
  emptyPackMovement,
  emptyPackStock,
  order,
  orderItem,
  productVariant,
  user,
} from "@bikalpo-project/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  creditRetailerExchangeOrder,
  creditWarehouseExchangeOrder,
  giveEmptiesForReceivedOrder,
  giveEmptiesForSupplierBill,
  returnExchangeEmpties,
} from "./empty-pack-stock";

const other = alias(productVariant, "other");

/** Everything below is rolled back. */
class Rollback extends Error {}

// Run: EMPTY_PACK_DB_TEST=1 bun test --env-file=../../apps/server/.env.localdb <this file>
const skip = process.env.EMPTY_PACK_DB_TEST !== "1";

test(
  "empties are counted once, on both sides of a sale",
  { skip },
  async () => {
    const suffix = randomUUID();
    const seller = {
      ownerId: `empty-seller-${suffix}`,
      ownerType: "warehouse",
    } as const;
    const shop = {
      ownerId: `empty-shop-${suffix}`,
      ownerType: "shop",
    } as const;
    try {
      await db.transaction(async (tx) => {
        await tx.insert(user).values(
          [seller, shop].map(({ ownerId, ownerType }) => ({
            id: ownerId,
            email: `${ownerId}@example.test`,
            name: ownerId,
            role:
              ownerType === "shop"
                ? ("shop_owner" as const)
                : ("warehouse" as const),
          })),
        );
        // The same size at a wholesaler and at a shop, as an order needs.
        const [pair] = await tx
          .select({ own: productVariant, sold: other })
          .from(productVariant)
          .innerJoin(
            other,
            and(
              eq(other.catalogVariantId, productVariant.catalogVariantId),
              ne(other.id, productVariant.id),
            ),
          )
          .limit(1);
        const { own, sold } = pair ?? {};
        assert.ok(sold && own);
        const place = async (
          orderType: "b2b" | "b2c",
          item: Partial<typeof orderItem.$inferInsert>,
        ) => {
          const [parent] = await tx
            .insert(order)
            .values({
              orderNumber: `T-${randomUUID().slice(0, 20)}`,
              orderType,
              shippingAddress: "Mirpur",
              shippingCity: "Dhaka",
              shippingName: "Test",
              shippingPhone: "01700000000",
              subtotal: "0.00",
              total: "0.00",
              userId: shop.ownerId,
              ...(orderType === "b2b"
                ? { warehouseId: seller.ownerId }
                : { shopId: shop.ownerId }),
            })
            .returning();
          assert.ok(parent);
          const [line] = await tx
            .insert(orderItem)
            .values({
              orderId: parent.id,
              productId: sold.productId,
              productName: "LPG Cylinder",
              productImage: "",
              productSize: "12 KG",
              quantity: 10,
              unitPrice: "2065.00",
              totalPrice: "20650.00",
              catalogVariantId: sold.catalogVariantId,
              variantId: sold.id,
              targetVariantId: own.id,
              cylinderSaleMode: "exchange",
              ...item,
            })
            .returning();
          assert.ok(line);
          return { line, orderId: parent.id };
        };
        const count = async (
          owner: typeof seller | typeof shop,
          variantId: number,
        ) => {
          const [row] = await tx
            .select({ quantity: emptyPackStock.availableQty })
            .from(emptyPackStock)
            .where(
              and(
                eq(emptyPackStock.ownerId, owner.ownerId),
                eq(emptyPackStock.variantId, variantId),
              ),
            );
          return row?.quantity ?? 0;
        };

        // Consumers bring empties: five sold, one customer brought none.
        const consumer = await place("b2c", {
          expectedEmptyPackQty: 5,
          collectedEmptyPackQty: 4,
          catalogVariantId: own.catalogVariantId,
          convertedToNewQty: 1,
          quantity: 5,
          variantId: own.id,
          targetVariantId: null,
        });
        for (let time = 0; time < 2; time += 1) {
          await creditRetailerExchangeOrder(tx, {
            orderId: consumer.orderId,
            shopId: shop.ownerId,
          });
        }
        assert.equal(await count(shop, own.id), 4);

        // The shop buys ten on Exchange and receives them in two parts. It has
        // four empties here, so the rest are ones it had before.
        const bought = await place("b2b", { receivedQty: 3 });
        const receive = () =>
          giveEmptiesForReceivedOrder(tx, { ...shop, orderId: bought.orderId });
        await receive();
        await receive();
        assert.equal(await count(shop, own.id), 1);
        await tx
          .update(orderItem)
          .set({ receivedQty: 10 })
          .where(eq(orderItem.id, bought.line.id));
        await receive();
        await receive();
        assert.equal(await count(shop, own.id), 0);
        await creditWarehouseExchangeOrder(tx, {
          orderId: bought.orderId,
          warehouseId: seller.ownerId,
        });
        assert.equal(await count(seller, sold.id), 10);

        // Two are sent back: two empties move the other way, once.
        for (let time = 0; time < 2; time += 1) {
          await returnExchangeEmpties(tx, {
            buyer: shop,
            line: bought.line,
            quantity: 2,
            returnId: 1,
            seller,
          });
        }
        assert.equal(await count(seller, sold.id), 8);
        assert.equal(await count(shop, own.id), 2);

        // A supplier added by hand takes one, and gives it back when the bill is
        // cancelled.
        const bill = {
          ...shop,
          purchaseItemId: -bought.line.id,
          quantity: 1,
          variantId: own.id,
        };
        await giveEmptiesForSupplierBill(tx, bill);
        assert.equal(await count(shop, own.id), 1);
        await giveEmptiesForSupplierBill(tx, { ...bill, cancelled: true });
        assert.equal(await count(shop, own.id), 2);

        // A New sale never moves an empty.
        const fresh = await place("b2b", {
          cylinderSaleMode: "new",
          receivedQty: 10,
        });
        await giveEmptiesForReceivedOrder(tx, {
          ...shop,
          orderId: fresh.orderId,
        });
        await returnExchangeEmpties(tx, {
          buyer: shop,
          line: fresh.line,
          quantity: 2,
          returnId: 2,
          seller,
        });
        assert.equal(await count(shop, own.id), 2);
        assert.equal(await count(seller, sold.id), 8);

        const moves = await tx
          .select({ quantity: emptyPackMovement.quantity })
          .from(emptyPackMovement)
          .where(eq(emptyPackMovement.ownerId, shop.ownerId));
        assert.deepEqual(
          moves.map((move) => move.quantity).sort((a, b) => a - b),
          [-2, -1, 1, 3, 4, 7],
        );
        throw new Rollback();
      });
    } catch (error) {
      if (!(error instanceof Rollback)) throw error;
    }
  },
);
