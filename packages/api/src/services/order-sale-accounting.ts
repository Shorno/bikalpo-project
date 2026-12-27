import {
	deliveryGroupInvoice,
	invoice,
	journalEntry,
	journalLine,
	order,
	orderReturn,
	user,
	warehouseDueCollection,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, inArray, isNotNull, like, lte, sql } from "drizzle-orm";
import { localDateString } from "../utils/date";
import { ensurePosPaymentAccount } from "./owner-finance-accounts";
import { postOwnerJournal } from "./purchase-accounting";
import {
	addSaleParts,
	invoiceSaleParts,
	PRODUCT_SALES_CODE,
	type SaleParts,
	saleIncomeLines,
} from "./sale-income";

/**
 * A seller's order sales in Finance (client 2026-12-23, item 10): a
 * wholesaler's to retailers, a retailer's to consumers. A sale
 * is booked when its invoice is delivered: the customer owes it. What the
 * customer pays goes into Cash, Bank or Online and comes off what they owe,
 * and returned goods come off both. Money paid before the delivery is on the
 * customer's account until the sale is booked.
 *
 * Each journal's number names its source, so nothing is ever booked twice.
 * The reports count the sales from the invoices themselves, not from these
 * journals (see `sellerInvoiceTotals`); what customers owe is the balance
 * of Customer Receivable.
 */
const PREFIX = "ORDF-";

const RECEIVABLE = "1101-accounts-receivable";
/** Product Sales, and the two names it had before 2026-12-24. */
const SALES_CODES = [
	PRODUCT_SALES_CODE,
	"4004-wholesale-sales",
	"4005-retail-sales",
];
/** Stands for the payment account, see postOwnerJournal. */
const MONEY = "1001-cash-on-hand";

const round = (value: number) => Math.round(value * 100) / 100;

type SourceOrder = Pick<
	typeof order.$inferSelect,
	"id" | "orderNumber" | "orderType" | "shopId" | "userId" | "warehouseId"
>;

type Seller = { ownerId: string; ownerType: "shop" | "warehouse" };

/** The wholesaler of a business order, the retailer of a consumer order. */
function sellerOf(source: SourceOrder): Seller | null {
	if (source.orderType === "b2b") {
		return source.warehouseId
			? { ownerId: source.warehouseId, ownerType: "warehouse" }
			: null;
	}
	return source.shopId ? { ownerId: source.shopId, ownerType: "shop" } : null;
}

async function customerName(tx: any, userId: string) {
	const buyer = await tx.query.user.findFirst({
		where: eq(user.id, userId),
		columns: { name: true, shopName: true, warehouseName: true },
	});
	return buyer?.shopName || buyer?.warehouseName || buyer?.name || "Customer";
}

async function memoFor(tx: any, label: string, source: SourceOrder) {
	// The Transactions page reads these parts by name.
	return [
		label,
		`Customer: ${await customerName(tx, source.userId)}`,
		`Reference: ${source.orderNumber}`,
	].join(" | ");
}

/**
 * The sale of a delivered invoice: the customer owes its total, which is the
 * goods, the delivery and any other charge, less the discount.
 */
export async function bookInvoiceSale(tx: any, invoiceId: number) {
	const row = await tx.query.invoice.findFirst({
		where: eq(invoice.id, invoiceId),
		with: { order: true },
	});
	const seller = row?.order ? sellerOf(row.order) : null;
	const amount = round(Number(row?.grandTotal ?? 0));
	if (!seller || row.deliveryStatus !== "delivered" || amount <= 0) return;
	await postOwnerJournal(tx, {
		actorId: seller.ownerId,
		journalNumber: `${PREFIX}S${row.id}`,
		lines: [
			{ accountCode: RECEIVABLE, debit: amount, credit: 0 },
			...saleIncomeLines(invoiceSaleParts(row)),
		],
		memo: await memoFor(tx, `Sale: ${row.invoiceNumber}`, row.order),
		...seller,
		sourceId: String(row.id),
		sourceType: "order",
		transactionDate: localDateString(row.deliveredAt ?? new Date()),
		transactionType: "product_sale_due",
	});
}

/** Cash, Bank or Online for the way a customer paid. */
export function moneyAccountMethod(method: string | null | undefined) {
	if (!method || method.startsWith("cash")) return "cash" as const;
	if (method.startsWith("bank")) return "bank" as const;
	return "online" as const;
}

/**
 * Money a customer paid on an order. `source` says where it was recorded: a
 * payment, a due collection, or a rider's delivery.
 */
export async function bookOrderPayment(
	tx: any,
	input: {
		source: { kind: "payment" | "collection" | "rider"; id: number };
		order: SourceOrder;
		amount: number;
		paidAt: Date;
		method?: string | null;
		/** The seller's own account, when the seller chose one. */
		paymentAccountId?: number | null;
		/** What it paid, e.g. the invoice numbers. */
		reference?: string | null;
	},
) {
	const seller = sellerOf(input.order);
	const amount = round(input.amount);
	if (!seller || amount <= 0) return;
	const paymentAccountId =
		input.paymentAccountId ??
		(
			await ensurePosPaymentAccount(tx, {
				method: moneyAccountMethod(input.method),
				...seller,
			})
		).id;
	const letter = { payment: "P", collection: "C", rider: "G" }[
		input.source.kind
	];
	await postOwnerJournal(tx, {
		actorId: seller.ownerId,
		journalNumber: `${PREFIX}${letter}${input.source.id}`,
		lines: [
			{ accountCode: MONEY, debit: amount, credit: 0 },
			{ accountCode: RECEIVABLE, debit: 0, credit: amount },
		],
		memo: await memoFor(
			tx,
			`Customer payment: ${input.reference || input.order.orderNumber}`,
			input.order,
		),
		...seller,
		paymentAccountId,
		sourceId: String(input.source.id),
		sourceType: "payment",
		transactionDate: localDateString(input.paidAt),
		transactionType: "customer_payment",
	});
}

/** What a customer paid later on a due of a wholesaler's POS sale. */
export async function bookPosDuePayment(
	tx: any,
	input: {
		amount: number;
		invoiceNo: string;
		paidAt: Date;
		paymentAccountId: number;
		paymentId: number;
		warehouseId: string;
	},
) {
	const amount = round(input.amount);
	await postOwnerJournal(tx, {
		actorId: input.warehouseId,
		// Beside the sale's own WPOS- journal, which put the due there.
		journalNumber: `WPOS-D${input.paymentId}`,
		lines: [
			{ accountCode: MONEY, debit: amount, credit: 0 },
			{ accountCode: RECEIVABLE, debit: 0, credit: amount },
		],
		memo: `Customer payment: ${input.invoiceNo}`,
		ownerId: input.warehouseId,
		ownerType: "warehouse",
		paymentAccountId: input.paymentAccountId,
		sourceId: String(input.paymentId),
		sourceType: "payment",
		transactionDate: localDateString(input.paidAt),
		transactionType: "customer_payment",
	});
}

/**
 * Money already taken on an order without a payment row: by the rider, or as
 * a due collection. A cash-on-delivery settlement covers the whole due, so
 * this part of it is in the books already.
 */
export async function collectedOnOrder(tx: any, orderId: number) {
	const [row] = await tx
		.select({
			total: sql<string>`
        COALESCE((SELECT SUM(${deliveryGroupInvoice.amountCollected})
          FROM ${deliveryGroupInvoice}
          WHERE ${deliveryGroupInvoice.invoiceId} IN (SELECT ${invoice.id} FROM ${invoice} WHERE ${invoice.orderId} = ${orderId})), 0)
        + COALESCE((SELECT SUM(${warehouseDueCollection.amount})
          FROM ${warehouseDueCollection}
          WHERE ${warehouseDueCollection.invoiceId} IN (SELECT ${invoice.id} FROM ${invoice} WHERE ${invoice.orderId} = ${orderId})), 0)`,
		})
		.from(order)
		.where(eq(order.id, orderId));
	return Number(row?.total ?? 0);
}

/**
 * The account an order's sale was booked on, so its return comes off the same
 * one: sales before 2026-12-24 are on Wholesale Sales or Retail Sales.
 */
async function soldUnder(tx: any, orderId: number, seller: Seller) {
	const invoices = await tx
		.select({ id: invoice.id })
		.from(invoice)
		.where(eq(invoice.orderId, orderId));
	if (invoices.length === 0) return PRODUCT_SALES_CODE;
	const [line] = await tx
		.select({ code: journalLine.accountCode })
		.from(journalLine)
		.innerJoin(journalEntry, eq(journalLine.journalEntryId, journalEntry.id))
		.where(
			and(
				eq(journalEntry.ownerId, seller.ownerId),
				eq(journalEntry.ownerType, seller.ownerType),
				inArray(
					journalEntry.journalNumber,
					invoices.map((row: { id: number }) => `${PREFIX}S${row.id}`),
				),
				inArray(journalLine.accountCode, SALES_CODES),
			),
		)
		.limit(1);
	return line?.code ?? PRODUCT_SALES_CODE;
}

/**
 * A settled return: the goods come off the sales and off what the customer
 * owes. A part they already paid is then owed back to them.
 */
export async function bookSaleReturn(tx: any, returnId: number) {
	const row = await tx.query.orderReturn.findFirst({
		where: eq(orderReturn.id, returnId),
		with: { order: true },
	});
	const seller = row?.order ? sellerOf(row.order) : null;
	const amount = round(Number(row?.settlementAmount ?? 0));
	if (!seller || !row.settlement || amount <= 0) return;
	await postOwnerJournal(tx, {
		actorId: seller.ownerId,
		journalNumber: `${PREFIX}R${row.id}`,
		lines: [
			{
				accountCode: await soldUnder(tx, row.order.id, seller),
				debit: amount,
				credit: 0,
			},
			{ accountCode: RECEIVABLE, debit: 0, credit: amount },
		],
		memo: await memoFor(
			tx,
			`Sale return: ${row.returnRef ?? `RET-${row.id}`}`,
			row.order,
		),
		...seller,
		sourceId: String(row.id),
		sourceType: "order",
		// The day the goods came back, as Profit & Loss counts it.
		transactionDate: localDateString(row.collectedAt ?? new Date()),
		transactionType: "sale_return",
	});
}

/**
 * A seller's order sales for the reports, from the invoices: delivered in
 * the period, less the goods that came back in it. `received` is what was
 * paid on those invoices.
 */
export async function sellerInvoiceTotals(
	input: Seller & { from: Date; to: Date },
) {
	const sold =
		input.ownerType === "shop"
			? and(eq(order.shopId, input.ownerId), eq(order.orderType, "b2c"))
			: and(eq(order.warehouseId, input.ownerId), eq(order.orderType, "b2b"));
	const { db } = await import("@bikalpo-project/db");
	const { invoiceBalances } = await import("./invoice-balance");
	const [rows, [returned], [booked]] = await Promise.all([
		db
			.select({
				id: invoice.id,
				orderId: invoice.orderId,
				grandTotal: invoice.grandTotal,
				discountAmount: invoice.discountAmount,
				deliveryCharge: invoice.deliveryCharge,
				shippingCharge: invoice.shippingCharge,
				otherCharge: invoice.otherCharge,
				deliveredAt: invoice.deliveredAt,
				createdAt: invoice.createdAt,
				saleId: journalEntry.id,
			})
			.from(invoice)
			.innerJoin(order, eq(invoice.orderId, order.id))
			.leftJoin(
				journalEntry,
				sql`${journalEntry.journalNumber} = ${`${PREFIX}S`} || ${invoice.id}::text`,
			)
			.where(and(sold, eq(invoice.deliveryStatus, "delivered"))),
		db
			.select({
				total: sql<string>`COALESCE(SUM(${orderReturn.settlementAmount}), 0)`,
			})
			.from(orderReturn)
			.innerJoin(order, eq(orderReturn.orderId, order.id))
			.where(
				and(
					sold,
					isNotNull(orderReturn.settlement),
					gte(orderReturn.collectedAt, input.from),
					lte(orderReturn.collectedAt, input.to),
				),
			),
		// What a wholesaler's POS sales hold on Customer Receivable. The report counts their due
		// from the sales themselves.
		db
			.select({
				total: sql<string>`COALESCE(SUM(${journalLine.debit} - ${journalLine.credit}), 0)`,
			})
			.from(journalLine)
			.innerJoin(journalEntry, eq(journalLine.journalEntryId, journalEntry.id))
			.where(
				and(
					eq(journalEntry.ownerId, input.ownerId),
					eq(journalEntry.ownerType, "warehouse"),
					eq(journalEntry.status, "posted"),
					eq(journalLine.accountCode, RECEIVABLE),
					like(journalEntry.journalNumber, "WPOS-%"),
					lte(journalEntry.transactionDate, localDateString(input.to)),
				),
			),
	]);
	const balances = await invoiceBalances([
		...new Set(rows.map((row) => row.orderId)),
	]);

	const parts: SaleParts[] = [];
	let received = 0;
	let unbookedDue = 0;
	for (const row of rows) {
		const deliveredAt = row.deliveredAt ?? row.createdAt;
		if (deliveredAt > input.to) continue;
		const balance = balances.get(row.id);
		// A booked sale's due is on Customer Receivable already.
		if (!row.saleId) unbookedDue += balance?.due ?? 0;
		if (deliveredAt < input.from) continue;
		parts.push(invoiceSaleParts(row));
		received += balance?.paid ?? 0;
	}
	const delivered = addSaleParts(parts);
	// What came back comes off the goods.
	const earned = {
		...delivered,
		goods: round(delivered.goods - Number(returned?.total ?? 0)),
	};
	return {
		...earned,
		/** All of it together. */
		sales: round(
			earned.goods + earned.delivery + earned.other - earned.discount,
		),
		received: round(received),
		/** Owed on invoices delivered before Finance booked these sales. */
		unbookedDue: round(unbookedDue),
		posReceivable: round(Number(booked?.total ?? 0)),
	};
}
