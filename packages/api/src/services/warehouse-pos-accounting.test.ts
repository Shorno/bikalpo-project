import assert from "node:assert/strict";
import test from "node:test";

import { buildWarehousePosPosting } from "./warehouse-pos-accounting";

test("warehouse POS posting balances split receipts, receivable, and sales", () => {
	const posting = buildWarehousePosPosting({
		total: 240,
		due: 40,
		payments: [
			{ paymentAccountId: 7, appliedAmount: 100 },
			{ paymentAccountId: 8, appliedAmount: 100 },
		],
	});

	assert.deepEqual(posting, [
		{ kind: "payment", paymentAccountId: 7, debit: 100, credit: 0 },
		{ kind: "payment", paymentAccountId: 8, debit: 100, credit: 0 },
		{ kind: "receivable", debit: 40, credit: 0 },
		{
			kind: "income",
			accountCode: "4001-product-sales",
			debit: 0,
			credit: 240,
		},
	]);
	assert.equal(
		posting.reduce((sum, line) => sum + line.debit, 0),
		posting.reduce((sum, line) => sum + line.credit, 0),
	);
});

test("warehouse POS posting keeps delivery and discount apart", () => {
	const posting = buildWarehousePosPosting({
		deliveryCharge: 60,
		discount: 100,
		total: 960,
		due: 0,
		payments: [{ paymentAccountId: 7, appliedAmount: 960 }],
	});

	assert.deepEqual(
		posting.flatMap((line) =>
			line.kind === "income"
				? [[line.accountCode, line.credit - line.debit]]
				: [],
		),
		[
			["4001-product-sales", 1000],
			["4002-delivery-charge-income", 60],
			["4015-sales-discount", -100],
		],
	);
	assert.equal(
		posting.reduce((sum, line) => sum + line.debit, 0),
		posting.reduce((sum, line) => sum + line.credit, 0),
	);
});

test("warehouse POS posting rejects totals that do not reconcile", () => {
	assert.throws(
		() =>
			buildWarehousePosPosting({
				total: 240,
				due: 50,
				payments: [{ paymentAccountId: 7, appliedAmount: 100 }],
			}),
		/reconcile/i,
	);
});
