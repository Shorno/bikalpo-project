import {
	invoice,
	journalEntry,
	type order,
	orderReturn,
	payment,
	purchaseEvent,
	user,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { localDateString } from "../utils/date";
import { moneyAccountMethod } from "./order-sale-accounting";
import { ensurePosPaymentAccount } from "./owner-finance-accounts";
import { postOwnerJournal } from "./purchase-accounting";
import { appendOrderPurchaseEvent } from "./purchase-history";

/**
 * The buyer's side of a wholesaler's order sale (client's Finance.pdf,
 * 2026-12-24): the same invoice, amount and day as the wholesaler's own entry
 * in order-sale-accounting. Goods become stock the buyer owes for when they
 * are delivered; confirming the receipt later only moves the stock.
 *
 * Each journal's number names its source, so nothing is ever booked twice.
 */
const PREFIX = "ORDF-B";

const INVENTORY = "1003-inventory";
const PAYABLE = "2001-accounts-payable";
const SUPPLIER_ADVANCE = "1103-supplier-advance";
/** Stands for the payment account, see postOwnerJournal. */
const MONEY = "1001-cash-on-hand";

const round = (value: number) => Math.round(value * 100) / 100;

type SourceOrder = Pick<
	typeof order.$inferSelect,
	"id" | "orderNumber" | "orderType" | "userId" | "warehouseId"
>;

/** A business that buys keeps books; a consumer does not. */
async function buyerOf(tx: any, source: SourceOrder) {
	if (source.orderType !== "b2b" || !source.warehouseId) return null;
	const buyer = await tx.query.user.findFirst({
		where: eq(user.id, source.userId),
		columns: { role: true },
	});
	const ownerType =
		buyer?.role === "shop_owner"
			? ("shop" as const)
			: buyer?.role === "warehouse"
				? ("warehouse" as const)
				: null;
	return ownerType ? { ownerId: source.userId, ownerType } : null;
}

async function memoFor(tx: any, label: string, source: SourceOrder) {
	const seller = await tx.query.user.findFirst({
		where: eq(user.id, source.warehouseId ?? ""),
		columns: { name: true, warehouseName: true },
	});
	// The Transactions page reads these parts by name.
	return [
		label,
		`Supplier: ${seller?.warehouseName || seller?.name || "Supplier"}`,
		`Reference: ${source.orderNumber}`,
	].join(" | ");
}

async function hasReceiptJournal(tx: any, source: SourceOrder) {
	const entry = await tx.query.journalEntry.findFirst({
		where: and(
			eq(journalEntry.ownerId, source.userId),
			eq(journalEntry.transactionType, "purchase_receipt"),
			eq(journalEntry.sourceType, "purchase_event"),
			eq(journalEntry.sourceId, String(source.id)),
		),
		columns: { id: true },
	});
	return Boolean(entry);
}

/** Whether the deliveries of an order are in its buyer's books. */
export async function deliveriesAreBooked(tx: any, orderId: number) {
	const invoices = await tx
		.select({ id: invoice.id })
		.from(invoice)
		.where(eq(invoice.orderId, orderId));
	if (invoices.length === 0) return false;
	const entry = await tx.query.journalEntry.findFirst({
		where: inArray(
			journalEntry.journalNumber,
			invoices.map((row: { id: number }) => `${PREFIX}${row.id}`),
		),
		columns: { id: true },
	});
	return Boolean(entry);
}

/** The purchase of a delivered invoice: stock in, owed to the supplier. */
export async function bookInvoicePurchase(tx: any, invoiceId: number) {
	const row = await tx.query.invoice.findFirst({
		where: eq(invoice.id, invoiceId),
		with: { order: true },
	});
	const amount = round(Number(row?.grandTotal ?? 0));
	if (!row?.order || row.deliveryStatus !== "delivered" || amount <= 0) return;
	const buyer = await buyerOf(tx, row.order);
	// Orders received before 2026-12-24 were booked by the receipt itself.
	if (!buyer || (await hasReceiptJournal(tx, row.order))) return;
	const transactionDate = localDateString(row.deliveredAt ?? new Date());
	await postOwnerJournal(tx, {
		actorId: buyer.ownerId,
		journalNumber: `${PREFIX}${row.id}`,
		lines: [
			{ accountCode: INVENTORY, debit: amount, credit: 0 },
			{ accountCode: PAYABLE, debit: 0, credit: amount },
		],
		memo: await memoFor(tx, `Purchase: ${row.invoiceNumber}`, row.order),
		...buyer,
		sourceId: String(row.id),
		sourceType: "order",
		transactionDate,
		transactionType: "purchase_receipt",
	});
	await applyAdvance(tx, {
		amount,
		buyer,
		invoiceId: row.id,
		source: row.order,
		transactionDate,
	});
}

/** Money paid before the delivery comes off what the buyer now owes. */
async function applyAdvance(
	tx: any,
	input: {
		amount: number;
		buyer: { ownerId: string; ownerType: "shop" | "warehouse" };
		invoiceId: number;
		source: SourceOrder;
		transactionDate: string;
	},
) {
	const { buyer, source } = input;
	const [[paid], [applied]] = await Promise.all([
		tx
			.select({
				total: sql<string>`COALESCE(SUM(GREATEST(${payment.amount} - ${payment.refundedAmount}, 0)), 0)`,
			})
			.from(payment)
			.where(
				and(
					eq(payment.orderId, source.id),
					eq(payment.status, "completed"),
					eq(payment.purchasePurpose, "supplier_advance"),
				),
			),
		tx
			.select({
				total: sql<string>`COALESCE(SUM(${purchaseEvent.amount}), 0)`,
			})
			.from(purchaseEvent)
			.where(
				and(
					eq(purchaseEvent.orderId, source.id),
					eq(purchaseEvent.ownerId, buyer.ownerId),
					eq(purchaseEvent.eventType, "advance_applied"),
				),
			),
	]);
	const amount = round(
		Math.min(input.amount, Number(paid?.total) - Number(applied?.total)),
	);
	if (amount <= 0) return;
	await postOwnerJournal(tx, {
		actorId: buyer.ownerId,
		journalNumber: `${PREFIX}A${input.invoiceId}`,
		lines: [
			{ accountCode: PAYABLE, debit: amount, credit: 0 },
			{ accountCode: SUPPLIER_ADVANCE, debit: 0, credit: amount },
		],
		memo: await memoFor(tx, "Supplier advance applied", source),
		...buyer,
		sourceId: String(source.id),
		sourceType: "purchase_event",
		transactionDate: input.transactionDate,
		transactionType: "supplier_advance_applied",
	});
	await appendOrderPurchaseEvent(tx, {
		actorId: buyer.ownerId,
		amount,
		category: "accounting",
		description: "Supplier advance applied against Accounts Payable",
		eventType: "advance_applied",
		idempotencyKey: `invoice:${input.invoiceId}:advance-applied`,
		orderId: source.id,
		ownerId: buyer.ownerId,
		reference: source.orderNumber,
	});
}

/**
 * A payment the wholesaler recorded: the buyer's money went out. It has
 * already happened, so it is booked even when the buyer's account holds less.
 * What a buyer pays by itself is booked where it is recorded.
 */
export async function bookPaymentTakenBySeller(
	tx: any,
	input: {
		source: { kind: "payment" | "collection" | "rider"; id: number };
		order: SourceOrder;
		amount: number;
		paidAt: Date;
		method?: string | null;
		reference?: string | null;
	},
) {
	const buyer = await buyerOf(tx, input.order);
	const amount = round(input.amount);
	if (!buyer || amount <= 0) return;
	const account = await ensurePosPaymentAccount(tx, {
		method: moneyAccountMethod(input.method),
		...buyer,
	});
	const letter = { payment: "P", collection: "C", rider: "G" }[
		input.source.kind
	];
	await postOwnerJournal(tx, {
		actorId: buyer.ownerId,
		allowNegativeMoney: true,
		journalNumber: `${PREFIX}${letter}${input.source.id}`,
		lines: [
			{ accountCode: PAYABLE, debit: amount, credit: 0 },
			{ accountCode: MONEY, debit: 0, credit: amount },
		],
		memo: await memoFor(
			tx,
			`Supplier payment: ${input.reference || input.order.orderNumber}`,
			input.order,
		),
		...buyer,
		paymentAccountId: account.id,
		sourceId: String(input.source.id),
		sourceType: "payment",
		transactionDate: localDateString(input.paidAt),
		transactionType: "supplier_payment",
	});
}

/** A settled return: the goods leave the stock and what the buyer owes. */
export async function bookPurchaseReturn(tx: any, returnId: number) {
	const row = await tx.query.orderReturn.findFirst({
		where: eq(orderReturn.id, returnId),
		with: { order: true },
	});
	const amount = round(Number(row?.settlementAmount ?? 0));
	if (!row?.order || !row.settlement || amount <= 0) return;
	const buyer = await buyerOf(tx, row.order);
	if (!buyer) return;
	await postOwnerJournal(tx, {
		actorId: buyer.ownerId,
		journalNumber: `${PREFIX}R${row.id}`,
		lines: [
			{ accountCode: PAYABLE, debit: amount, credit: 0 },
			{ accountCode: INVENTORY, debit: 0, credit: amount },
		],
		memo: await memoFor(
			tx,
			`Purchase return: ${row.returnRef ?? `RET-${row.id}`}`,
			row.order,
		),
		...buyer,
		sourceId: String(row.id),
		sourceType: "purchase_return",
		// The day the goods went back, as the wholesaler counts it.
		transactionDate: localDateString(row.collectedAt ?? new Date()),
		transactionType: "purchase_return_due",
	});
}
