import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { db } from "@bikalpo-project/db";
import {
	invoice,
	journalEntry,
	journalLine,
	order,
	orderReturn,
	user,
} from "@bikalpo-project/db/schema";
import { eq, inArray } from "drizzle-orm";
import {
	bookInvoiceSale,
	bookOrderPayment,
	bookSaleReturn,
} from "./order-sale-accounting";

/** Everything below is rolled back. */
class Rollback extends Error {}

// Run: ORDER_SALE_DB_TEST=1 bun test --env-file=../../apps/server/.env <this file>
const skip = process.env.ORDER_SALE_DB_TEST !== "1";

test(
	"a wholesaler's sale, payment and return are booked once each",
	{ skip },
	async () => {
		const suffix = randomUUID();
		const sellerId = `sale-seller-${suffix}`;
		const buyerId = `sale-buyer-${suffix}`;
		try {
			await db.transaction(async (tx) => {
				await tx.insert(user).values(
					[sellerId, buyerId].map((id) => ({
						id,
						email: `${id}@example.test`,
						name: id,
					})),
				);
				const [parent] = await tx
					.insert(order)
					.values({
						orderNumber: `T-${suffix.slice(0, 20)}`,
						orderType: "b2b",
						shippingAddress: "Mirpur",
						shippingCity: "Dhaka",
						shippingName: "Test",
						shippingPhone: "01700000000",
						subtotal: "1000.00",
						total: "1000.00",
						userId: buyerId,
						warehouseId: sellerId,
					})
					.returning();
				const [bill] = await tx
					.insert(invoice)
					.values({
						customerId: buyerId,
						grandTotal: "1000.00",
						invoiceNumber: `I-${suffix.slice(0, 20)}`,
						orderId: parent!.id,
						subtotal: "1000.00",
					})
					.returning();

				const totals = async () => {
					const entries = await tx
						.select({ id: journalEntry.id })
						.from(journalEntry)
						.where(eq(journalEntry.ownerId, sellerId));
					const sums: Record<string, number> = {};
					if (entries.length === 0) return sums;
					const lines = await tx
						.select()
						.from(journalLine)
						.where(
							inArray(
								journalLine.journalEntryId,
								entries.map((row) => row.id),
							),
						);
					for (const line of lines) {
						sums[line.accountName] =
							(sums[line.accountName] ?? 0) +
							Number(line.debit) -
							Number(line.credit);
					}
					return sums;
				};

				await bookInvoiceSale(tx, bill!.id);
				assert.deepEqual(await totals(), {}, "not delivered: no sale yet");

				await tx
					.update(invoice)
					.set({ deliveredAt: new Date(), deliveryStatus: "delivered" })
					.where(eq(invoice.id, bill!.id));
				const pay = () =>
					bookOrderPayment(tx, {
						source: { kind: "payment", id: 2_000_000_001 },
						order: parent!,
						amount: 400,
						paidAt: new Date(),
						method: "bank",
					});
				const [back] = await tx
					.insert(orderReturn)
					.values({
						collectedAt: new Date(),
						items: [],
						orderId: parent!.id,
						reason: "Damaged",
						returnType: "partial",
						settlement: "adjust",
						settlementAmount: "100.00",
						totalAmount: "100.00",
						userId: buyerId,
					})
					.returning();
				// Twice: the second time changes nothing.
				for (let time = 0; time < 2; time += 1) {
					await bookInvoiceSale(tx, bill!.id);
					await pay();
					await bookSaleReturn(tx, back!.id);
				}
				assert.deepEqual(await totals(), {
					"Bank Account": 400,
					"Customer Receivable": 500,
					"Wholesale Sales": -900,
				});

				// A retailer's sale to a consumer is not booked here yet.
				await bookOrderPayment(tx, {
					source: { kind: "payment", id: 2_000_000_002 },
					order: { ...parent!, orderType: "b2c" },
					amount: 50,
					paidAt: new Date(),
				});
				assert.equal((await totals())["Customer Receivable"], 500);
				throw new Rollback();
			});
		} catch (error) {
			if (!(error instanceof Rollback)) throw error;
		}
	},
);
