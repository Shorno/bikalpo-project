import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addSaleParts,
  invoiceSaleParts,
  posSaleParts,
  saleIncomeLines,
} from "./sale-income";

const net = (lines: ReturnType<typeof saleIncomeLines>) =>
  Math.round(
    lines.reduce((sum, line) => sum + line.credit - line.debit, 0) * 100,
  ) / 100;

test("goods, delivery, other charge and discount each get their own line", () => {
  const parts = invoiceSaleParts({
    deliveryCharge: "150.00",
    discountAmount: "109.50",
    grandTotal: "2341.37",
    otherCharge: "50.00",
    shippingCharge: "0.00",
  });
  // 2,190.00 of goods and 60.87 VAT, which stays with the goods.
  assert.deepEqual(parts, {
    delivery: 150,
    discount: 109.5,
    goods: 2250.87,
    other: 50,
  });
  const lines = saleIncomeLines(parts);
  assert.deepEqual(
    lines.map((line) => line.accountCode),
    [
      "4001-product-sales",
      "4002-delivery-charge-income",
      "4014-miscellaneous-income",
      "4015-sales-discount",
    ],
  );
  assert.equal(net(lines), 2341.37);
});

test("a sale without charges is Product Sales only", () => {
  const lines = saleIncomeLines(
    posSaleParts({ deliveryCharge: "0.00", discount: "0.00", total: "3635" }),
  );
  assert.deepEqual(lines, [
    { accountCode: "4001-product-sales", credit: 3635, debit: 0 },
  ]);
});

test("amounts that cannot be split stay on Product Sales", () => {
  assert.deepEqual(
    posSaleParts({ deliveryCharge: "50", discount: "0", total: "20" }),
    { delivery: 0, discount: 0, goods: 20, other: 0 },
  );
});

test("sales add up part by part", () => {
  const sold = addSaleParts([
    posSaleParts({ deliveryCharge: "30.10", discount: "0", total: "130.30" }),
    posSaleParts({ deliveryCharge: "0", discount: "10.20", total: "89.80" }),
  ]);
  assert.deepEqual(sold, {
    delivery: 30.1,
    discount: 10.2,
    goods: 200.2,
    other: 0,
  });
});
