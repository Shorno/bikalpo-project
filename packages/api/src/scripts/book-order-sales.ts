/**
 * Books the order sales of wholesalers and retailers that were delivered,
 * paid or returned before Finance recorded them by itself (client 2026-12-23,
 * item 10). A consumer order completed with no payment recorded stays due.
 *
 *   bun --env-file=../../apps/server/.env src/scripts/book-order-sales.ts
 *
 * Safe to repeat: every journal is numbered by its source and written once.
 */
import { db } from "@bikalpo-project/db";
import {
	deliveryGroupInvoice,
	invoice,
	order,
	orderReturn,
	payment,
	warehouseDueCollection,
} from "@bikalpo-project/db/schema";
import { and, asc, eq, gt, isNotNull, or } from "drizzle-orm";
import { recordHandoverPayment } from "../services/handover-payment";
import {
	bookInvoiceSale,
	bookOrderPayment,
	bookSaleReturn,
	collectedOnOrder,
} from "../services/order-sale-accounting";

const sold = or(
	and(eq(order.orderType, "b2b"), isNotNull(order.warehouseId)),
	and(eq(order.orderType, "b2c"), isNotNull(order.shopId)),
);

// First, so the payments below include them.
const handovers = await db
	.select({
		invoiceId: invoice.id,
		shopId: order.shopId,
	})
	.from(invoice)
	.innerJoin(order, eq(invoice.orderId, order.id))
	.where(
		and(
			eq(order.orderType, "b2c"),
			isNotNull(order.shopId),
			eq(invoice.deliveryStatus, "delivered"),
		),
	)
	.orderBy(asc(invoice.id));
await db.transaction(async (tx) => {
	for (const row of handovers) {
		if (!row.shopId) continue;
		await recordHandoverPayment(tx, {
			shopId: row.shopId,
			invoiceId: row.invoiceId,
		});
	}
});

const [sales, payments, collections, riders, returns] = await Promise.all([
	db
		.select({ id: invoice.id })
		.from(invoice)
		.innerJoin(order, eq(invoice.orderId, order.id))
		.where(and(sold, eq(invoice.deliveryStatus, "delivered")))
		.orderBy(asc(invoice.id)),
	db
		.select({ payment, order })
		.from(payment)
		.innerJoin(order, eq(payment.orderId, order.id))
		.where(
			and(
				sold,
				eq(payment.status, "completed"),
				eq(payment.entryType, "payment"),
			),
		)
		.orderBy(asc(payment.id)),
	db
		.select({
			row: warehouseDueCollection,
			order,
			invoiceNumber: invoice.invoiceNumber,
		})
		.from(warehouseDueCollection)
		.innerJoin(invoice, eq(warehouseDueCollection.invoiceId, invoice.id))
		.innerJoin(order, eq(invoice.orderId, order.id))
		.where(sold),
	db
		.select({
			row: deliveryGroupInvoice,
			order,
			invoiceNumber: invoice.invoiceNumber,
		})
		.from(deliveryGroupInvoice)
		.innerJoin(invoice, eq(deliveryGroupInvoice.invoiceId, invoice.id))
		.innerJoin(order, eq(invoice.orderId, order.id))
		.where(and(sold, gt(deliveryGroupInvoice.amountCollected, "0"))),
	db
		.select({ id: orderReturn.id })
		.from(orderReturn)
		.innerJoin(order, eq(orderReturn.orderId, order.id))
		.where(and(sold, isNotNull(orderReturn.settlement))),
]);

await db.transaction(async (tx) => {
	for (const row of sales) await bookInvoiceSale(tx, row.id);
	for (const row of payments) {
		// A cash-on-delivery settlement covers what was already collected.
		const settlement = row.payment.idempotencyKey?.endsWith(":cod-receipt");
		const collected = settlement ? await collectedOnOrder(tx, row.order.id) : 0;
		await bookOrderPayment(tx, {
			source: { kind: "payment", id: row.payment.id },
			order: row.order,
			amount: Number(row.payment.amount) - collected,
			paidAt: row.payment.completedAt ?? row.payment.createdAt,
			method: row.payment.paymentMethod,
			// The seller's own account only when the seller recorded it.
			paymentAccountId:
				row.payment.paymentProvider === "seller_manual"
					? row.payment.paymentAccountId
					: null,
			reference: row.payment.referenceNo,
		});
	}
	for (const item of collections) {
		await bookOrderPayment(tx, {
			source: { kind: "collection", id: item.row.id },
			order: item.order,
			amount: Number(item.row.amount),
			paidAt: item.row.createdAt,
			method: item.row.paymentMethod,
			reference: item.invoiceNumber,
		});
	}
	for (const item of riders) {
		await bookOrderPayment(tx, {
			source: { kind: "rider", id: item.row.id },
			order: item.order,
			amount: Number(item.row.amountCollected),
			paidAt: item.row.deliveredAt ?? item.row.createdAt,
			method: item.row.paymentMethod,
			reference: item.invoiceNumber,
		});
	}
	for (const row of returns) await bookSaleReturn(tx, row.id);
});

console.log(
	`Checked ${sales.length} sales, ${payments.length} payments, ${collections.length + riders.length} collections and ${returns.length} returns.`,
);
process.exit(0);
