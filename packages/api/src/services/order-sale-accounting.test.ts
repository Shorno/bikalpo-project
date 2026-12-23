import assert from "node:assert/strict";
import { test } from "node:test";
import { moneyAccountMethod } from "./order-sale-accounting";

test("each way to pay goes to Cash, Bank or Online", () => {
	assert.equal(moneyAccountMethod("cash_on_delivery"), "cash");
	assert.equal(moneyAccountMethod(null), "cash");
	assert.equal(moneyAccountMethod("bank_transfer"), "bank");
	assert.equal(moneyAccountMethod("bkash"), "online");
	assert.equal(moneyAccountMethod("mobile_banking"), "online");
});
