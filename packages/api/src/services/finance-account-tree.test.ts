import assert from "node:assert/strict";
import test from "node:test";
import {
  assertDefaultFinanceSeeds,
  BANK_PARENT_CODE,
  DEFAULT_FINANCE_ACCOUNT_SEEDS,
  MOBILE_BANKING_PARENT_CODE,
} from "@bikalpo-project/db/accounting-defaults";

import {
  accountEdit,
  formerNameCode,
  moneyTotals,
  paymentAccountChoices,
  shownSign,
} from "./finance-account-tree";

test("the default list is the client's: 110 accounts, 62 banks, 4 MFS", () => {
  assertDefaultFinanceSeeds();
  const listed = DEFAULT_FINANCE_ACCOUNT_SEEDS.filter((row) => row.isListed);
  const under = (code: string) =>
    listed.filter((row) => row.parentCode === code).length;
  assert.equal(listed.length, 110);
  assert.equal(under(BANK_PARENT_CODE), 62);
  assert.equal(under(MOBILE_BANKING_PARENT_CODE), 4);
});

const edit = (accountType: string, balance: number, code = "own-account") =>
  accountEdit({ accountType, balance, codes: [code] });

test("a balance leaves only the name, and only for what is owned or owed", () => {
  const all = { details: true, name: true, type: true };
  const none = { details: false, name: false, type: false };
  const nameOnly = { ...none, name: true };

  for (const type of ["asset", "liability", "equity"]) {
    assert.deepEqual(edit(type, 10), nameOnly);
    assert.deepEqual(edit(type, 0), all);
  }
  for (const type of ["income", "cogs", "expense"]) {
    assert.deepEqual(edit(type, 10), none);
    assert.deepEqual(edit(type, 0), all);
  }
  // Below zero is a balance too.
  assert.deepEqual(edit("asset", -10), nameOnly);
});

test("what the app records on keeps its type; the totals keep their place", () => {
  assert.equal(edit("income", 0, "4001-product-sales").type, false);
  assert.equal(edit("income", 0, "4001-product-sales").details, true);
  assert.deepEqual(edit("asset", 0, BANK_PARENT_CODE), {
    details: false,
    name: true,
    type: false,
  });
});

const row = (
  id: number,
  code: string,
  type: string,
  balance: number,
  more = {},
) => ({
  accountNumber: null,
  code,
  currentBalance: String(balance),
  financeAccount: { sortOrder: id },
  financeAccountId: id,
  id,
  isActive: true,
  isDefault: false,
  name: code,
  providerName: null,
  type,
  ...more,
});

test("a payment offers Cash on Hand, Bank Account, then the banks in use", () => {
  const rows = [
    row(1, BANK_PARENT_CODE, "bank", 0),
    row(2, MOBILE_BANKING_PARENT_CODE, "mobile_banking", 10),
    row(3, "bank-a", "bank", 0),
    row(4, "bank-b", "bank", 50),
    row(5, "1001-cash-on-hand", "cash", 0, { isDefault: true }),
  ];
  assert.deepEqual(
    paymentAccountChoices(rows).map((choice) => choice.name),
    ["1001-cash-on-hand", BANK_PARENT_CODE, "bank-b", "bank-a"],
  );
});

test("the balance sheet has one total for the banks and one for mobile", () => {
  assert.deepEqual(
    moneyTotals([
      row(1, BANK_PARENT_CODE, "bank", 100, { name: "Bank Account" }),
      row(2, "bank-a", "bank", 20),
      row(3, "1001-cash-on-hand", "cash", 0, {
        isDefault: true,
        name: "Cash on Hand",
      }),
      row(4, "till", "cash", 0),
      row(5, "bkash", "mobile_banking", 5),
    ]),
    [
      { amount: 0, label: "Cash on Hand" },
      { amount: 120, label: "Bank Account" },
      { amount: 5, label: "Mobile Banking (MFS)" },
    ],
  );
});

test("an entry from before still finds its account", () => {
  assert.equal(formerNameCode("Online Banking"), MOBILE_BANKING_PARENT_CODE);
  assert.equal(formerNameCode("Discrepancy"), "6801-discrepancy");
  assert.equal(formerNameCode("Staff Salary"), undefined);
});

test("Sales Discount shows a minus, Cash Over & Short a plus when over", () => {
  const sign = (accountType: string, code: string, normalBalance: string) =>
    shownSign({ accountType, code, normalBalance });
  assert.equal(sign("income", "4015-sales-discount", "debit"), -1);
  assert.equal(sign("expense", "6801-discrepancy", "debit"), -1);
  assert.equal(sign("income", "4001-product-sales", "credit"), 1);
  assert.equal(sign("expense", "6203-office-rent", "debit"), 1);
});
