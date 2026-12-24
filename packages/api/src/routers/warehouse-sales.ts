import { db } from "@bikalpo-project/db";
import {
	deliveryGroupInvoice,
	estimate,
	invoice,
	invoiceItem,
	order,
	user,
	warehouseDueCollection,
	warehousePosPayment,
	warehousePosSale,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, gte, inArray, lte, type SQL } from "drizzle-orm";
import { z } from "zod";
import { warehouseProcedure } from "../index";
import { invoiceBalances } from "../services/invoice-balance";
import {
	bookOrderPayment,
	bookPosDuePayment,
	moneyAccountMethod,
} from "../services/order-sale-accounting";
import { bookPaymentTakenBySeller } from "../services/order-purchase-accounting";
import { ensurePosPaymentAccount } from "../services/owner-finance-accounts";
import {
	formatMethod,
	getOrderSourceLabel,
	getSaleDetail,
	getSaleStatus,
	toMoney,
	toNumber,
} from "../services/sale-detail";
import { salesOverview } from "../services/sales-overview";

const saleTypeInput = z
	.enum(["all", "pos", "order", "salesman", "pre_order"])
	.default("all");

const saleStatusInput = z
	.enum(["all", "completed", "due", "cancelled"])
	.default("all");

const salePaymentInput = z
	.enum(["all", "cash", "bkash", "nagad", "bank", "due"])
	.default("all");

const saleDateInput = z
	.enum(["today", "this_week", "this_month", "custom", "all"])
	.default("all");

type SaleType = z.infer<typeof saleTypeInput>;
type SaleStatus = Exclude<z.infer<typeof saleStatusInput>, "all">;
type SalePayment = z.infer<typeof salePaymentInput>;

type PaymentHistoryRow = {
	date: Date;
	method: string;
	amount: number;
	reference: string | null;
};

type NormalizedSaleRow = {
	key: string;
	kind: "pos" | "invoice";
	id: number;
	invoiceNumber: string;
	date: Date;
	customerName: string;
	customerPhone: string | null;
	type: Exclude<SaleType, "all">;
	typeLabel: string;
	typeDetail: string | null;
	total: number;
	paid: number;
	due: number;
	paymentMethod: string | null;
	paymentMethodLabel: string;
	status: SaleStatus;
	statusLabel: string;
	sourceId: string | null;
	orderId: number | null;
	orderNumber: string | null;
	estimateRef: string | null;
	salesmanId: string | null;
	salesmanName: string | null;
	itemCount: number;
	firstItemName: string | null;
};

function normalizePaymentMethod(
	method: string | null | undefined,
): SalePayment {
	if (!method) return "all";
	if (method === "bank_transfer") return "bank";
	if (method === "cash_on_delivery") return "cash";
	if (method === "bank") return "bank";
	if (method === "cash") return "cash";
	if (method === "bkash") return "bkash";
	if (method === "nagad") return "nagad";
	if (method === "due") return "due";
	return "all";
}

function getDateRange(input: {
	dateRange: z.infer<typeof saleDateInput>;
	dateFrom?: string;
	dateTo?: string;
}) {
	if (input.dateRange === "all") return null;

	const now = new Date();
	let start: Date | null = null;
	let end: Date | null = null;

	if (input.dateRange === "today") {
		start = new Date(now);
		start.setHours(0, 0, 0, 0);
		end = new Date(now);
		end.setHours(23, 59, 59, 999);
	}

	if (input.dateRange === "this_week") {
		start = new Date(now);
		start.setDate(now.getDate() - now.getDay());
		start.setHours(0, 0, 0, 0);
		end = new Date(start);
		end.setDate(start.getDate() + 6);
		end.setHours(23, 59, 59, 999);
	}

	if (input.dateRange === "this_month") {
		start = new Date(now.getFullYear(), now.getMonth(), 1);
		end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
		end.setHours(23, 59, 59, 999);
	}

	if (input.dateRange === "custom") {
		start = input.dateFrom ? new Date(input.dateFrom) : null;
		end = input.dateTo ? new Date(input.dateTo) : null;
		if (start && !Number.isNaN(start.getTime())) start.setHours(0, 0, 0, 0);
		if (end && !Number.isNaN(end.getTime())) end.setHours(23, 59, 59, 999);
	}

	return { start, end };
}

function getOrderSaleType(source: string): Exclude<SaleType, "all" | "pos"> {
	if (source === "salesman") return "salesman";
	if (source === "pre_order") return "pre_order";
	return "order";
}

function passesSearch(row: NormalizedSaleRow, search?: string) {
	const term = search?.trim().toLowerCase();
	if (!term) return true;

	return [
		row.invoiceNumber,
		row.customerName,
		row.customerPhone,
		row.orderNumber,
		row.estimateRef,
		row.salesmanName,
	]
		.filter(Boolean)
		.some((value) => String(value).toLowerCase().includes(term));
}

function passesPayment(row: NormalizedSaleRow, payment: SalePayment) {
	if (payment === "all") return true;
	if (payment === "due") return row.due > 0;
	return normalizePaymentMethod(row.paymentMethod) === payment;
}

function getPeakWindow(rows: NormalizedSaleRow[]) {
	if (rows.length === 0) return "No sales";

	const buckets = new Map<number, number>();
	for (const row of rows) {
		const hour = new Date(row.date).getHours();
		const start = Math.floor(hour / 2) * 2;
		buckets.set(start, (buckets.get(start) ?? 0) + 1);
	}

	const [peakStart] = [...buckets.entries()].sort((left, right) => {
		if (right[1] !== left[1]) return right[1] - left[1];
		return left[0] - right[0];
	})[0] ?? [0, 0];

	return `${formatHour(peakStart)} - ${formatHour((peakStart + 2) % 24)}`;
}

function formatHour(hour: number) {
	const suffix = hour >= 12 ? "PM" : "AM";
	const normalized = hour % 12 || 12;
	return `${normalized}${suffix}`;
}

function buildInsights(rows: NormalizedSaleRow[]) {
	const highestSale = rows.reduce<NormalizedSaleRow | null>((highest, row) => {
		if (!highest || row.total > highest.total) return row;
		return highest;
	}, null);

	const typeCounts = new Map<string, number>();
	for (const row of rows) {
		typeCounts.set(row.typeLabel, (typeCounts.get(row.typeLabel) ?? 0) + 1);
	}

	const mostCommonType =
		[...typeCounts.entries()].sort((left, right) => {
			if (right[1] !== left[1]) return right[1] - left[1];
			return left[0].localeCompare(right[0]);
		})[0]?.[0] ?? "No sales";

	return {
		highestSale: highestSale
			? {
					amount: highestSale.total,
					invoiceNumber: highestSale.invoiceNumber,
				}
			: null,
		mostCommonType,
		dueTransactions: rows.filter((row) => row.due > 0).length,
		peakSalesTime: getPeakWindow(rows),
	};
}

export const warehouseSalesRouter = {
	listSales: warehouseProcedure
		.route({
			method: "GET",
			path: "/warehouse/sales",
			tags: ["Warehouse Sales"],
			summary: "List warehouse sales",
		})
		.input(
			z.object({
				search: z.string().optional(),
				dateRange: saleDateInput,
				dateFrom: z.string().optional(),
				dateTo: z.string().optional(),
				type: saleTypeInput,
				status: saleStatusInput,
				payment: salePaymentInput,
				salesmanId: z.string().optional(),
				page: z.number().int().min(1).default(1),
				limit: z.number().int().min(1).max(100).default(20),
			}),
		)
		.handler(async ({ context, input }) => {
			const warehouseId = context.session.user.id;
			const dateRange = getDateRange(input);

			const [warehouseUser, salesmen] = await Promise.all([
				db.query.user.findFirst({
					where: eq(user.id, warehouseId),
					columns: { name: true, warehouseName: true },
				}),
				db
					.select({
						id: user.id,
						name: user.name,
					})
					.from(user)
					.where(
						and(eq(user.role, "salesman"), eq(user.warehouseId, warehouseId)),
					)
					.orderBy(user.name),
			]);

			const posConditions: SQL[] = [
				eq(warehousePosSale.warehouseId, warehouseId),
			];
			if (dateRange?.start)
				posConditions.push(gte(warehousePosSale.createdAt, dateRange.start));
			if (dateRange?.end)
				posConditions.push(lte(warehousePosSale.createdAt, dateRange.end));

			const invoiceConditions: SQL[] = [
				eq(order.warehouseId, warehouseId),
				eq(order.orderType, "b2b"),
				// Every invoice of an order: a wholesaler's later invoices of an
				// order are "split" invoices of their own (order-dispatch), not
				// parts of the first one, so nothing is counted twice.
			];
			if (dateRange?.start)
				invoiceConditions.push(gte(invoice.createdAt, dateRange.start));
			if (dateRange?.end)
				invoiceConditions.push(lte(invoice.createdAt, dateRange.end));

			const [posSales, invoiceRows] = await Promise.all([
				db.query.warehousePosSale.findMany({
					where: and(...posConditions),
					with: {
						items: {
							columns: {
								id: true,
								productName: true,
								variantLabel: true,
							},
						},
						payments: {
							columns: {
								amount: true,
								paymentMethod: true,
								paidAt: true,
								transactionRef: true,
							},
							orderBy: [desc(warehousePosPayment.paidAt)],
						},
					},
					orderBy: [desc(warehousePosSale.createdAt)],
				}),
				db
					.select({
						id: invoice.id,
						invoiceNumber: invoice.invoiceNumber,
						orderId: invoice.orderId,
						customerId: invoice.customerId,
						paymentStatus: invoice.paymentStatus,
						deliveryStatus: invoice.deliveryStatus,
						subtotal: invoice.subtotal,
						discountAmount: invoice.discountAmount,
						deliveryCharge: invoice.deliveryCharge,
						taxAmount: invoice.taxAmount,
						grandTotal: invoice.grandTotal,
						createdAt: invoice.createdAt,
						deliveredAt: invoice.deliveredAt,
						updatedAt: invoice.updatedAt,
						orderNumber: order.orderNumber,
						orderSource: order.orderSource,
						orderStatus: order.status,
						orderPaymentMethod: order.paymentMethod,
						shippingName: order.shippingName,
						shippingPhone: order.shippingPhone,
						customerName: user.name,
						customerPhone: user.phoneNumber,
						shopName: user.shopName,
						warehouseName: user.warehouseName,
					})
					.from(invoice)
					.innerJoin(order, eq(invoice.orderId, order.id))
					.leftJoin(user, eq(invoice.customerId, user.id))
					.where(and(...invoiceConditions))
					.orderBy(desc(invoice.createdAt)),
			]);

			const invoiceIds = invoiceRows.map((row) => row.id);
			const orderIds = invoiceRows.map((row) => row.orderId);

			const [invoiceItems, invoicePayments, estimateRows, balances] = await Promise.all([
				invoiceIds.length
					? db
							.select({
								invoiceId: invoiceItem.invoiceId,
								productName: invoiceItem.productName,
							})
							.from(invoiceItem)
							.where(inArray(invoiceItem.invoiceId, invoiceIds))
					: Promise.resolve([]),
				invoiceIds.length
					? db
							.select({
								invoiceId: deliveryGroupInvoice.invoiceId,
								method: deliveryGroupInvoice.paymentMethod,
								amount: deliveryGroupInvoice.amountCollected,
								transactionId: deliveryGroupInvoice.transactionId,
								paidAt: deliveryGroupInvoice.deliveredAt,
								createdAt: deliveryGroupInvoice.createdAt,
							})
							.from(deliveryGroupInvoice)
							.where(inArray(deliveryGroupInvoice.invoiceId, invoiceIds))
					: Promise.resolve([]),
				orderIds.length
					? db
							.select({
								orderId: estimate.convertedOrderId,
								estimateNumber: estimate.estimateNumber,
								salesmanId: estimate.salesmanId,
								salesmanName: user.name,
							})
							.from(estimate)
							.leftJoin(user, eq(estimate.salesmanId, user.id))
							.where(inArray(estimate.convertedOrderId, orderIds))
					: Promise.resolve([]),
				invoiceBalances(orderIds),
			]);

			const itemCounts = new Map<number, number>();
			const firstItemNames = new Map<number, string>();
			for (const item of invoiceItems) {
				itemCounts.set(
					item.invoiceId,
					(itemCounts.get(item.invoiceId) ?? 0) + 1,
				);
				if (!firstItemNames.has(item.invoiceId)) {
					firstItemNames.set(item.invoiceId, item.productName);
				}
			}

			const invoicePaymentsById = new Map<number, PaymentHistoryRow[]>();
			for (const payment of invoicePayments) {
				const amount = toNumber(payment.amount);
				if (amount <= 0) continue;
				const rows = invoicePaymentsById.get(payment.invoiceId) ?? [];
				rows.push({
					date: payment.paidAt ?? payment.createdAt,
					method: payment.method ?? "cash",
					amount,
					reference: payment.transactionId,
				});
				invoicePaymentsById.set(payment.invoiceId, rows);
			}

			const estimateByOrderId = new Map(
				estimateRows
					.filter((row) => row.orderId !== null)
					.map((row) => [row.orderId as number, row]),
			);

			const posRows: NormalizedSaleRow[] = posSales.map((sale) => {
				const total = toNumber(sale.total);
				const paid = toNumber(sale.paid);
				const due = toNumber(sale.due);
				const status = getSaleStatus(sale.status, due);
				const firstPayment = sale.payments[0];
				const method = firstPayment?.paymentMethod ?? sale.paymentMethod;

				return {
					key: `pos-${sale.id}`,
					kind: "pos",
					id: sale.id,
					invoiceNumber: sale.invoiceNo,
					date: sale.createdAt,
					customerName: sale.customerName,
					customerPhone: sale.customerPhone,
					type: "pos",
					typeLabel: "POS",
					typeDetail: sale.saleType,
					total,
					paid,
					due,
					paymentMethod: method,
					paymentMethodLabel: formatMethod(method),
					status: status.status,
					statusLabel: status.label,
					sourceId: `POS-${sale.id}`,
					orderId: null,
					orderNumber: null,
					estimateRef: null,
					salesmanId: null,
					salesmanName: null,
					itemCount: sale.items.length,
					firstItemName: sale.items[0]?.productName ?? null,
				};
			});

			const orderInvoiceRows: NormalizedSaleRow[] = invoiceRows.map((row) => {
				const total = toNumber(row.grandTotal);
				const paymentRows = invoicePaymentsById.get(row.id) ?? [];
				const balance = balances.get(row.id);
				const paid = balance?.paid ?? 0;
				const due =
					row.orderStatus === "cancelled" ? 0 : (balance?.due ?? 0);
				const status = getSaleStatus(row.orderStatus, due);
				const source = getOrderSaleType(row.orderSource);
				const estimateInfo = estimateByOrderId.get(row.orderId);
				const method =
					balance?.payments[0]?.method ??
					paymentRows[0]?.method ??
					row.orderPaymentMethod;

				return {
					key: `invoice-${row.id}`,
					kind: "invoice",
					id: row.id,
					invoiceNumber: row.invoiceNumber,
					date: row.createdAt,
					customerName:
						row.warehouseName ||
						row.shopName ||
						row.customerName ||
						row.shippingName,
					customerPhone: row.customerPhone || row.shippingPhone,
					type: source,
					typeLabel: getOrderSourceLabel(row.orderSource),
					typeDetail: row.orderSource,
					total,
					paid,
					due,
					paymentMethod: method,
					paymentMethodLabel: formatMethod(method),
					status: status.status,
					statusLabel: status.label,
					sourceId: row.orderNumber,
					orderId: row.orderId,
					orderNumber: row.orderNumber,
					estimateRef: estimateInfo?.estimateNumber ?? null,
					salesmanId: estimateInfo?.salesmanId ?? null,
					salesmanName: estimateInfo?.salesmanName ?? null,
					itemCount: itemCounts.get(row.id) ?? 0,
					firstItemName: firstItemNames.get(row.id) ?? null,
				};
			});

			const scopedRows = [...posRows, ...orderInvoiceRows]
				.filter((row) => input.status === "all" || row.status === input.status)
				.filter((row) => passesPayment(row, input.payment))
				.filter(
					(row) => !input.salesmanId || row.salesmanId === input.salesmanId,
				)
				.filter((row) => passesSearch(row, input.search))
				.sort(
					(left, right) =>
						new Date(right.date).getTime() - new Date(left.date).getTime(),
				);

			const sourceCounts = scopedRows.reduce(
				(counts, row) => {
					counts[row.type] = (counts[row.type] ?? 0) + 1;
					return counts;
				},
				{
					pos: 0,
					order: 0,
					salesman: 0,
					pre_order: 0,
				} as Record<Exclude<SaleType, "all">, number>,
			);

			const allRows = scopedRows.filter(
				(row) => input.type === "all" || row.type === input.type,
			);

			const offset = (input.page - 1) * input.limit;
			const rows = allRows.slice(offset, offset + input.limit);

			return {
				warehouse: {
					label:
						warehouseUser?.warehouseName || warehouseUser?.name || "Warehouse",
				},
				summary: {
					counts: sourceCounts,
					totalSales: allRows.reduce(
						(sumValue, row) => sumValue + row.total,
						0,
					),
					totalPaid: allRows.reduce((sumValue, row) => sumValue + row.paid, 0),
					totalDue: allRows.reduce((sumValue, row) => sumValue + row.due, 0),
				},
				insights: buildInsights(allRows),
				filterOptions: { salesmen },
				rows,
				exportRows: allRows,
				pagination: {
					page: input.page,
					limit: input.limit,
					totalCount: allRows.length,
					totalPages: Math.ceil(allRows.length / input.limit),
				},
			};
		}),

	/** The Overview card above the list (client 2026-12-23). */
	getSalesOverview: warehouseProcedure
		.route({
			method: "GET",
			path: "/warehouse/sales-overview",
			tags: ["Warehouse Sales"],
			summary: "Sales KPIs and trend for this month or the last 12 months",
		})
		.input(z.object({ period: z.enum(["month", "year"]).default("month") }))
		.handler(({ context, input }) =>
			salesOverview(
				{ kind: "warehouse", id: context.session.user.id },
				input.period,
			),
		),

	getSaleDetail: warehouseProcedure
		.route({
			method: "GET",
			path: "/warehouse/sales/{kind}/{id}",
			tags: ["Warehouse Sales"],
			summary: "Get warehouse sale detail",
		})
		.input(
			z.object({
				kind: z.enum(["pos", "invoice"]),
				id: z.number().int().positive(),
			}),
		)
		.handler(({ context, input }) =>
			getSaleDetail({ kind: "warehouse", id: context.session.user.id }, input),
		),

	collectDue: warehouseProcedure
		.route({
			method: "POST",
			path: "/warehouse/sales/collect-due",
			tags: ["Warehouse Sales"],
			summary: "Collect due payment for a sale",
		})
		.input(
			z.object({
				kind: z.enum(["pos", "invoice"]),
				id: z.number().int().positive(),
				amount: z.number().positive(),
				paymentMethod: z.enum(["cash", "bkash", "nagad", "bank"]),
				transactionRef: z.string().optional(),
				note: z.string().optional(),
			}),
		)
		.handler(async ({ context, input }) => {
			const warehouseId = context.session.user.id;

			if (input.kind === "pos") {
				const sale = await db.query.warehousePosSale.findFirst({
					where: and(
						eq(warehousePosSale.id, input.id),
						eq(warehousePosSale.warehouseId, warehouseId),
					),
				});

				if (!sale) {
					throw new ORPCError("NOT_FOUND", { message: "Sale not found" });
				}

				const currentDue = toNumber(sale.due);
				if (currentDue <= 0) {
					throw new ORPCError("BAD_REQUEST", {
						message: "This sale has no outstanding due",
					});
				}

				if (input.amount > currentDue) {
					throw new ORPCError("BAD_REQUEST", {
						message: `Amount exceeds outstanding due of ${toMoney(currentDue)}`,
					});
				}

				const newPaid = toNumber(sale.paid) + input.amount;
				const newDue = Math.max(0, currentDue - input.amount);

				await db.transaction(async (tx) => {
					const account = await ensurePosPaymentAccount(tx, {
						method: moneyAccountMethod(input.paymentMethod),
						ownerId: warehouseId,
						ownerType: "warehouse",
					});
					const [created] = await tx
						.insert(warehousePosPayment)
						.values({
							saleId: sale.id,
							paymentAccountId: account.id,
							paymentMethod: input.paymentMethod,
							amount: toMoney(input.amount),
							transactionRef: input.transactionRef || null,
							note: input.note || null,
							createdById: warehouseId,
						})
						.returning({ id: warehousePosPayment.id });
					await bookPosDuePayment(tx, {
						amount: input.amount,
						invoiceNo: sale.invoiceNo,
						paidAt: new Date(),
						paymentAccountId: account.id,
						paymentId: created!.id,
						warehouseId,
					});

					await tx
						.update(warehousePosSale)
						.set({
							paid: toMoney(newPaid),
							due: toMoney(newDue),
						})
						.where(eq(warehousePosSale.id, sale.id));
				});

				return {
					success: true,
					paid: toMoney(newPaid),
					due: toMoney(newDue),
				};
			}

			// Invoice-based due collection
			const invoiceData = await db.query.invoice.findFirst({
				where: eq(invoice.id, input.id),
				with: {
					order: true,
				},
			});

			if (
				!invoiceData ||
				!invoiceData.order ||
				invoiceData.order.warehouseId !== warehouseId
			) {
				throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
			}

			// Calculate current paid/due from existing payments
			const existingPayments = await db
				.select({
					amount: deliveryGroupInvoice.amountCollected,
				})
				.from(deliveryGroupInvoice)
				.where(eq(deliveryGroupInvoice.invoiceId, invoiceData.id));

			const existingDueCollections = await db
				.select({
					amount: warehouseDueCollection.amount,
				})
				.from(warehouseDueCollection)
				.where(eq(warehouseDueCollection.invoiceId, invoiceData.id));

			const total = toNumber(invoiceData.grandTotal);
			let paid = existingPayments.reduce(
				(sum, p) => sum + toNumber(p.amount),
				0,
			);
			paid += existingDueCollections.reduce(
				(sum, p) => sum + toNumber(p.amount),
				0,
			);

			if (
				paid <= 0 &&
				["collected", "settled"].includes(invoiceData.paymentStatus)
			) {
				paid = total;
			}

			const currentDue = Math.max(0, total - paid);

			if (currentDue <= 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: "This invoice has no outstanding due",
				});
			}

			if (input.amount > currentDue) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Amount exceeds outstanding due of ${toMoney(currentDue)}`,
				});
			}

			const newPaid = paid + input.amount;
			const newDue = Math.max(0, currentDue - input.amount);

			const parentOrder = invoiceData.order;
			await db.transaction(async (tx) => {
				const [created] = await tx
					.insert(warehouseDueCollection)
					.values({
						warehouseId,
						invoiceId: invoiceData.id,
						paymentMethod: input.paymentMethod,
						amount: toMoney(input.amount),
						transactionRef: input.transactionRef || null,
						note: input.note || null,
						collectedById: warehouseId,
					})
					.returning({ id: warehouseDueCollection.id });
				const taken = {
					source: { kind: "collection" as const, id: created!.id },
					order: parentOrder,
					amount: input.amount,
					paidAt: new Date(),
					method: input.paymentMethod,
					reference: invoiceData.invoiceNumber,
				};
				await bookOrderPayment(tx, taken);
				await bookPaymentTakenBySeller(tx, taken);

				// If fully paid, update invoice payment status
				if (newDue <= 0) {
					await tx
						.update(invoice)
						.set({ paymentStatus: "collected" })
						.where(eq(invoice.id, invoiceData.id));
				}
			});

			return {
				success: true,
				paid: toMoney(newPaid),
				due: toMoney(newDue),
			};
		}),
};
