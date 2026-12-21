import {
	financeAccount,
	financePaymentAccount,
	financialLedger,
	journalEntry,
	journalLine,
	warehousePosPayment,
} from "@bikalpo-project/db/schema";
import { and, eq, gte, inArray, like, lte, sql } from "drizzle-orm";

import { resolveOwnerPostingAccounts } from "./owner-finance-accounts";

type PaymentPostingLine = {
	kind: "payment";
	paymentAccountId: number;
	debit: number;
	credit: number;
};

type NamedPostingLine = {
	kind: "receivable" | "sales";
	debit: number;
	credit: number;
};

export type WarehousePosPostingLine = PaymentPostingLine | NamedPostingLine;

type PaymentAccountWithFinance = typeof financePaymentAccount.$inferSelect & {
	financeAccount: typeof financeAccount.$inferSelect;
};

type Database = typeof import("@bikalpo-project/db")["db"];
type WarehousePosTransaction = Parameters<
	Parameters<Database["transaction"]>[0]
>[0];

export function buildWarehousePosPosting(input: {
	total: number;
	due: number;
	payments: Array<{ paymentAccountId: number; appliedAmount: number }>;
}): WarehousePosPostingLine[] {
	const total = Number(input.total.toFixed(2));
	const due = Number(input.due.toFixed(2));
	const applied = Number(
		input.payments
			.reduce((sum, payment) => sum + payment.appliedAmount, 0)
			.toFixed(2),
	);
	if (Number((applied + due).toFixed(2)) !== total) {
		throw new Error("Warehouse POS payment and due amounts do not reconcile");
	}

	return [
		...input.payments
			.filter((payment) => payment.appliedAmount > 0)
			.map((payment) => ({
				kind: "payment" as const,
				paymentAccountId: payment.paymentAccountId,
				debit: Number(payment.appliedAmount.toFixed(2)),
				credit: 0,
			})),
		...(due > 0
			? [{ kind: "receivable" as const, debit: due, credit: 0 }]
			: []),
		{ kind: "sales" as const, debit: 0, credit: total },
	];
}

function toMoney(value: number) {
	return (Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2);
}

export async function postWarehousePosSaleAccounting(
	tx: WarehousePosTransaction,
	input: {
		actorId: string;
		due: number;
		invoiceNo: string;
		ownerId: string;
		payments: Array<{
			appliedAmount: number;
			paymentAccountId: number;
		}>;
		saleDate: string;
		saleId: number;
		total: number;
	},
) {
	const journalNumber = `WPOS-${input.saleId}`;
	const existing = await tx.query.journalEntry.findFirst({
		where: eq(journalEntry.journalNumber, journalNumber),
	});
	if (existing) return existing;

	const posting = buildWarehousePosPosting(input);
	const paymentAccountIds = input.payments.map(
		(payment) => payment.paymentAccountId,
	);
	const paymentAccounts = (
		paymentAccountIds.length
			? await tx.query.financePaymentAccount.findMany({
					where: and(
						inArray(financePaymentAccount.id, paymentAccountIds),
						eq(financePaymentAccount.ownerId, input.ownerId),
						eq(financePaymentAccount.ownerType, "warehouse"),
						eq(financePaymentAccount.isActive, true),
					),
					with: { financeAccount: true },
				})
			: []
	) as PaymentAccountWithFinance[];
	const paymentAccountById = new Map<number, PaymentAccountWithFinance>(
		paymentAccounts.map((account) => [account.id, account]),
	);
	if (paymentAccountById.size !== new Set(paymentAccountIds).size) {
		throw new Error("Select active payment accounts owned by this warehouse");
	}

	const accounts = await resolveOwnerPostingAccounts(tx, {
		accountCodes: [
			"4004-wholesale-sales",
			...(input.due > 0 ? ["1101-accounts-receivable"] : []),
		],
		ownerId: input.ownerId,
		ownerType: "warehouse",
	});
	const receivableAccount = accounts.get("1101-accounts-receivable") ?? null;
	const salesAccount = accounts.get("4004-wholesale-sales");
	if (!salesAccount) throw new Error("Wholesale Sales is not configured");
	const resolvedLines = posting.map((line) => {
		const account =
			line.kind === "payment"
				? paymentAccountById.get(line.paymentAccountId)?.financeAccount
				: line.kind === "receivable"
					? receivableAccount
					: salesAccount;
		if (!account)
			throw new Error(`Finance account for ${line.kind} is not configured`);
		return { ...line, account };
	});

	for (const payment of input.payments.filter(
		(candidate) => candidate.appliedAmount > 0,
	)) {
		const account = paymentAccountById.get(payment.paymentAccountId);
		if (!account) {
			throw new Error("Payment account is not configured for this warehouse");
		}
		const [updated] = await tx
			.update(financePaymentAccount)
			.set({
				currentBalance: sql`${financePaymentAccount.currentBalance}::numeric + ${payment.appliedAmount}`,
				updatedAt: new Date(),
			})
			.where(eq(financePaymentAccount.id, account.id))
			.returning({ currentBalance: financePaymentAccount.currentBalance });
		const balanceAfter = Number(updated?.currentBalance ?? 0);
		await tx.insert(financialLedger).values({
			amount: toMoney(payment.appliedAmount),
			balanceAfter: toMoney(balanceAfter),
			balanceBefore: toMoney(balanceAfter - payment.appliedAmount),
			description: `Warehouse POS sale ${input.invoiceNo} | Payment account: ${account.name}`,
			direction: "credit",
			entryType: "sale",
			ownerId: input.ownerId,
			ownerType: "warehouse",
			referenceId: account.id,
			referenceType: "adjustment",
		});
	}

	for (const line of resolvedLines) {
		// A shared account holds no one's balance; the payment account does.
		if (line.account.ownerId === null) continue;
		const delta =
			line.account.normalBalance === "debit"
				? line.debit - line.credit
				: line.credit - line.debit;
		await tx
			.update(financeAccount)
			.set({
				currentBalance: sql`${financeAccount.currentBalance}::numeric + ${delta}`,
				updatedAt: new Date(),
			})
			.where(eq(financeAccount.id, line.account.id));
	}

	if (receivableAccount && input.due > 0) {
		const refreshed = await tx.query.financeAccount.findFirst({
			where: eq(financeAccount.id, receivableAccount.id),
		});
		const balanceAfter = Number(refreshed?.currentBalance ?? 0);
		await tx.insert(financialLedger).values({
			amount: toMoney(input.due),
			balanceAfter: toMoney(balanceAfter),
			balanceBefore: toMoney(balanceAfter - input.due),
			description: `Warehouse POS sale ${input.invoiceNo} | Accounts Receivable`,
			direction: "debit",
			entryType: "sale",
			ownerId: input.ownerId,
			ownerType: "warehouse",
			referenceId: receivableAccount.id,
			referenceType: "adjustment",
		});
	}

	const refreshedSales = await tx.query.financeAccount.findFirst({
		where: eq(financeAccount.id, salesAccount.id),
	});
	const salesBalanceAfter = Number(refreshedSales?.currentBalance ?? 0);
	await tx.insert(financialLedger).values({
		amount: toMoney(input.total),
		balanceAfter: toMoney(salesBalanceAfter),
		balanceBefore: toMoney(salesBalanceAfter - input.total),
		description: `Warehouse POS sale ${input.invoiceNo} | Wholesale Sales`,
		direction: "credit",
		entryType: "sale",
		ownerId: input.ownerId,
		ownerType: "warehouse",
		referenceId: salesAccount.id,
		referenceType: "adjustment",
	});

	const paidTo = paymentAccounts.map((account) => account.name).join(", ");
	const memo = `Warehouse POS sale ${input.invoiceNo}${
		paidTo ? ` | Payment account: ${paidTo}` : ""
	}`;
	const [created] = await tx
		.insert(journalEntry)
		.values({
			journalNumber,
			ownerId: input.ownerId,
			ownerType: "warehouse",
			transactionType: input.due > 0 ? "product_sale_due" : "product_sale_cash",
			sourceType: "adjustment",
			sourceId: String(input.saleId),
			transactionDate: input.saleDate,
			memo,
			status: "posted",
			createdById: input.actorId,
		})
		.returning();
	if (!created) throw new Error("Could not create warehouse POS journal");

	await tx.insert(journalLine).values(
		resolvedLines.map((line, index) => ({
			journalEntryId: created.id,
			financeAccountId: line.account.id,
			accountCode: line.account.code,
			accountName: line.account.name,
			accountType: line.account.accountType,
			normalBalance: line.account.normalBalance,
			debit: toMoney(line.debit),
			credit: toMoney(line.credit),
			memo,
			lineOrder: index + 1,
		})),
	);

	return created;
}

/** Journal number of a retailer POS sale. Reports find the sales by prefix. */
export const RETAILER_POS_JOURNAL_PREFIX = "RPOS-";

/**
 * Books a retailer POS sale like the wholesaler's (client 2026-12-21, item
 * 23): the money goes into the payment account of the method, and Retail Sales
 * gets the full amount paid (offer discount taken off, delivery charge added).
 * Runs in the sale's own transaction; a sale is only ever booked once.
 */
export async function postRetailerPosSaleAccounting(
	tx: WarehousePosTransaction,
	input: {
		actorId: string;
		invoiceNo: string;
		ownerId: string;
		paymentAccountId: number;
		saleDate: string;
		saleId: number;
		total: number;
	},
) {
	const journalNumber = `${RETAILER_POS_JOURNAL_PREFIX}${input.saleId}`;
	const existing = await tx.query.journalEntry.findFirst({
		where: eq(journalEntry.journalNumber, journalNumber),
	});
	if (existing) return existing;

	const posting = buildWarehousePosPosting({
		due: 0,
		payments: [
			{
				appliedAmount: input.total,
				paymentAccountId: input.paymentAccountId,
			},
		],
		total: input.total,
	});
	const accounts = await resolveOwnerPostingAccounts(tx, {
		accountCodes: ["4005-retail-sales"],
		ownerId: input.ownerId,
		ownerType: "shop",
	});
	const salesAccount = accounts.get("4005-retail-sales");
	if (!salesAccount) throw new Error("Retail Sales is not configured");

	const [paymentAccount] = await tx
		.update(financePaymentAccount)
		.set({
			currentBalance: sql`${financePaymentAccount.currentBalance}::numeric + ${input.total}`,
			updatedAt: new Date(),
		})
		.where(
			and(
				eq(financePaymentAccount.id, input.paymentAccountId),
				eq(financePaymentAccount.ownerId, input.ownerId),
				eq(financePaymentAccount.ownerType, "shop"),
			),
		)
		.returning();
	if (!paymentAccount) throw new Error("POS payment account was not found");
	const moneyAccount = await tx.query.financeAccount.findFirst({
		where: eq(financeAccount.id, paymentAccount.financeAccountId),
	});
	if (!moneyAccount) throw new Error("POS finance account was not found");
	await tx
		.update(financeAccount)
		.set({
			currentBalance: sql`${financeAccount.currentBalance}::numeric + ${input.total}`,
			updatedAt: new Date(),
		})
		.where(eq(financeAccount.id, salesAccount.id));

	const memo = `POS sale ${input.invoiceNo} | Payment account: ${paymentAccount.name}`;
	const [created] = await tx
		.insert(journalEntry)
		.values({
			createdById: input.actorId,
			journalNumber,
			memo,
			ownerId: input.ownerId,
			ownerType: "shop",
			sourceId: String(input.saleId),
			sourceType: "adjustment",
			status: "posted",
			transactionDate: input.saleDate,
			transactionType: "product_sale_cash",
		})
		.returning();
	if (!created) throw new Error("Could not create retailer POS journal");

	await tx.insert(journalLine).values(
		posting.map((line, index) => {
			const account = line.kind === "payment" ? moneyAccount : salesAccount;
			return {
				accountCode: account.code,
				accountName:
					line.kind === "payment" ? paymentAccount.name : account.name,
				accountType: account.accountType,
				credit: toMoney(line.credit),
				debit: toMoney(line.debit),
				financeAccountId: account.id,
				journalEntryId: created.id,
				lineOrder: index + 1,
				memo,
				normalBalance: account.normalBalance,
			};
		}),
	);

	return created;
}

/**
 * Takes a voided retailer POS sale back out of the books. Sales made before
 * POS was connected to Finance have no journal, so nothing changes for them.
 */
export async function voidRetailerPosSaleAccounting(
	tx: WarehousePosTransaction,
	input: { ownerId: string; reason: string; saleId: number },
) {
	const [entry] = await tx
		.update(journalEntry)
		.set({
			status: "voided",
			updatedAt: new Date(),
			voidReason: input.reason,
			voidedAt: new Date(),
		})
		.where(
			and(
				eq(
					journalEntry.journalNumber,
					`${RETAILER_POS_JOURNAL_PREFIX}${input.saleId}`,
				),
				eq(journalEntry.ownerId, input.ownerId),
				eq(journalEntry.ownerType, "shop"),
				eq(journalEntry.status, "posted"),
			),
		)
		.returning({ id: journalEntry.id });
	if (!entry) return;

	const [lines, payments] = await Promise.all([
		tx.query.journalLine.findMany({
			where: eq(journalLine.journalEntryId, entry.id),
		}),
		tx.query.warehousePosPayment.findMany({
			where: and(
				eq(warehousePosPayment.saleId, input.saleId),
				eq(warehousePosPayment.entryType, "payment"),
			),
		}),
	]);
	for (const line of lines.filter((row) => Number(row.credit) > 0)) {
		await tx
			.update(financeAccount)
			.set({
				currentBalance: sql`${financeAccount.currentBalance}::numeric - ${line.credit}::numeric`,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(financeAccount.id, line.financeAccountId),
					eq(financeAccount.ownerId, input.ownerId),
				),
			);
	}
	for (const payment of payments) {
		if (!payment.paymentAccountId) continue;
		await tx
			.update(financePaymentAccount)
			.set({
				currentBalance: sql`${financePaymentAccount.currentBalance}::numeric - ${payment.amount}::numeric`,
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(financePaymentAccount.id, payment.paymentAccountId),
					eq(financePaymentAccount.ownerId, input.ownerId),
				),
			);
	}
}

/** Retailer POS sales booked in Finance in a period; voided sales are out. */
export async function getRetailerPosJournalRevenue(input: {
	endDate: string;
	ownerId: string;
	startDate: string;
}) {
	const { db } = await import("@bikalpo-project/db");
	const [row] = await db
		.select({
			total: sql<string>`COALESCE(SUM(${journalLine.credit}::numeric - ${journalLine.debit}::numeric), 0)::text`,
		})
		.from(journalLine)
		.innerJoin(journalEntry, eq(journalLine.journalEntryId, journalEntry.id))
		.where(
			and(
				eq(journalEntry.ownerId, input.ownerId),
				eq(journalEntry.ownerType, "shop"),
				eq(journalEntry.status, "posted"),
				like(journalEntry.journalNumber, `${RETAILER_POS_JOURNAL_PREFIX}%`),
				eq(journalLine.accountType, "income"),
				gte(journalEntry.transactionDate, input.startDate),
				lte(journalEntry.transactionDate, input.endDate),
			),
		);
	return Number(row?.total ?? 0);
}
