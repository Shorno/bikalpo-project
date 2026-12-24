import {
	invoice,
	order,
	payment,
	paymentAllocation,
} from "@bikalpo-project/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { localDateString } from "../utils/date";
import { SELLER_RECORDED_PROVIDER } from "./customer-pay";
import { bookOrderPayment, moneyAccountMethod } from "./order-sale-accounting";
import { ensurePosPaymentAccount } from "./owner-finance-accounts";
import {
	lockPaymentBillNo,
	nextPaymentBillNo,
	paymentDateTime,
} from "./supplier-order-pay";

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * When a retailer's invoice is handed over, records the Handoff Balance: the
 * money taken at the door for empty cylinders that did not come back. What the
 * invoice owes stays due, until the shop records it with Pay on the customer's
 * page (user 2026-12-24). Only a POS sale is always paid in full.
 */
export async function recordHandoverPayment(
	tx: any,
	input: {
		shopId: string;
		invoiceId: number;
	},
) {
	const row = await tx.query.invoice.findFirst({
		where: eq(invoice.id, input.invoiceId),
		with: { order: true },
	});
	if (row?.order?.orderType !== "b2c" || row.order.shopId !== input.shopId) {
		return;
	}
	const shop = { ownerId: input.shopId, ownerType: "shop" as const };
	const paidOn = localDateString(row.deliveredAt ?? new Date());

	const balance = round(Number(row.handoffBalance ?? 0));
	const balanceKey = `handover:${row.id}:balance`;
	const recorded = await tx.query.payment.findFirst({
		where: eq(payment.idempotencyKey, balanceKey),
	});
	if (balance > 0 && !recorded) {
		const method = row.handoffPaymentMethod ?? "cash";
		const account = await ensurePosPaymentAccount(tx, {
			...shop,
			method: moneyAccountMethod(method),
		});
		const completedAt = paymentDateTime(paidOn);
		await lockPaymentBillNo(tx, row.order.userId);
		const [created] = await tx
			.insert(payment)
			.values({
				amount: balance.toFixed(2),
				billNo: await nextPaymentBillNo(tx, row.order.userId),
				completedAt,
				idempotencyKey: balanceKey,
				orderId: row.order.id,
				paymentAccountId: account.id,
				paymentMethod: method,
				paymentProvider: SELLER_RECORDED_PROVIDER,
				referenceNo: row.handoffPaymentReference ?? row.invoiceNumber,
				status: "completed",
				verifiedAt: completedAt,
			})
			.returning();
		await tx.insert(paymentAllocation).values({
			amount: balance.toFixed(2),
			invoiceId: row.id,
			paymentId: created.id,
		});
		// The balance was added to the totals only, never to a due.
		await tx
			.update(invoice)
			.set({ paidAmount: sql`${invoice.paidAmount}::numeric + ${balance}` })
			.where(eq(invoice.id, row.id));
		await tx
			.update(order)
			.set({ paidAmount: sql`${order.paidAmount}::numeric + ${balance}` })
			.where(eq(order.id, row.order.id));
		await bookOrderPayment(tx, {
			source: { kind: "payment", id: created.id },
			order: row.order,
			amount: balance,
			paidAt: completedAt,
			paymentAccountId: account.id,
			reference: row.invoiceNumber,
		});
	}

	// Paid before it was handed over.
	if (Number(row.dueAmount) <= 0) {
		await tx
			.update(invoice)
			.set({ paymentStatus: "collected" })
			.where(and(eq(invoice.id, row.id), eq(invoice.paymentStatus, "unpaid")));
	}
	if (Number(row.order.dueAmount) <= 0) {
		await tx
			.update(order)
			.set({ paymentStatus: "paid" })
			.where(eq(order.id, row.order.id));
	}
}
