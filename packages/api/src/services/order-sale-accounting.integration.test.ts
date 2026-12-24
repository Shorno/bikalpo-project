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
import { recordHandoverPayment } from "./handover-payment";
import {
	bookInvoicePurchase,
	bookPaymentTakenBySeller,
	bookPurchaseReturn,
	deliveriesAreBooked,
} from "./order-purchase-accounting";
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
	"sales, payments and returns are booked once each, both sellers",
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
						role: id === buyerId ? ("shop_owner" as const) : ("warehouse" as const),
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
						deliveryCharge: "50.00",
						discountAmount: "80.00",
						grandTotal: "1000.00",
						invoiceNumber: `I-${suffix.slice(0, 20)}`,
						orderId: parent!.id,
						subtotal: "1030.00",
					})
					.returning();

				const totals = async (ownerId = sellerId) => {
					const entries = await tx
						.select({ id: journalEntry.id })
						.from(journalEntry)
						.where(eq(journalEntry.ownerId, ownerId));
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
				await bookInvoicePurchase(tx, bill!.id);
				assert.deepEqual(await totals(), {}, "not delivered: no sale yet");
				assert.deepEqual(await totals(buyerId), {}, "nor a purchase");
				assert.equal(await deliveriesAreBooked(tx, parent!.id), false);

				await tx
					.update(invoice)
					.set({ deliveredAt: new Date(), deliveryStatus: "delivered" })
					.where(eq(invoice.id, bill!.id));
				const money = {
					source: { kind: "payment" as const, id: 2_000_000_001 },
					order: parent!,
					amount: 400,
					paidAt: new Date(),
					method: "bank",
				};
				const pay = async () => {
					await bookOrderPayment(tx, money);
					await bookPaymentTakenBySeller(tx, money);
				};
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
					await bookInvoicePurchase(tx, bill!.id);
					await pay();
					await bookSaleReturn(tx, back!.id);
					await bookPurchaseReturn(tx, back!.id);
				}
				assert.deepEqual(await totals(), {
					"Bank Account": 400,
					"Customer Receivable": 500,
					"Other Income (Delivery)": -50,
					// The return came off the goods.
					"Product Sales": -930,
					"Sales Discount": 80,
				});

				// The buyer owes what the seller is waiting for.
				assert.deepEqual(await totals(buyerId), {
					"Bank Account": -400,
					"Product Inventory": 900,
					"Supplier Payable": -500,
				});
				assert.equal(await deliveriesAreBooked(tx, parent!.id), true);

				// The same for a retailer's sale to a consumer, in the shop's books.
				await tx
					.update(order)
					.set({ orderType: "b2c", shopId: sellerId, warehouseId: null })
					.where(eq(order.id, parent!.id));
				const [consumerBill] = await tx
					.insert(invoice)
					.values({
						customerId: buyerId,
						deliveredAt: new Date(),
						deliveryStatus: "delivered",
						dueAmount: "300.00",
						grandTotal: "350.00",
						handoffBalance: "50.00",
						handoffPaymentMethod: "bkash",
						invoiceNumber: `C-${suffix.slice(0, 20)}`,
						orderId: parent!.id,
						subtotal: "350.00",
					})
					.returning();
				await tx.delete(orderReturn).where(eq(orderReturn.id, back!.id));
				await tx.delete(invoice).where(eq(invoice.id, bill!.id));
				await tx
					.update(order)
					.set({ dueAmount: "300.00" })
					.where(eq(order.id, parent!.id));
				// Twice: the second time changes nothing.
				for (let time = 0; time < 2; time += 1) {
					await bookInvoiceSale(tx, consumerBill!.id);
					await bookInvoicePurchase(tx, consumerBill!.id);
					await recordHandoverPayment(tx, {
						shopId: sellerId,
						invoiceId: consumerBill!.id,
					});
				}
				assert.deepEqual(await totals(), {
					"Bank Account": 400,
					"Customer Receivable": 800,
					"Mobile Banking (MFS)": 50,
					"Other Income (Delivery)": -50,
					// Both sellers sell under Product Sales, each in its own books.
					"Product Sales": -1280,
					"Sales Discount": 80,
				});
				assert.equal(
					(await totals(buyerId))["Product Inventory"],
					900,
					"a consumer keeps no books",
				);
				const [paid] = await tx
					.select()
					.from(invoice)
					.where(eq(invoice.id, consumerBill!.id));
				assert.equal(paid!.dueAmount, "300.00");
				assert.equal(paid!.paidAmount, "50.00");
				throw new Rollback();
			});
		} catch (error) {
			if (!(error instanceof Rollback)) throw error;
		}
	},
);
