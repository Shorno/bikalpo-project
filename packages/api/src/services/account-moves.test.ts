import assert from "node:assert/strict";
import { test } from "node:test";

import { dayAfter, movedPerAccount } from "./account-moves";

const accounts = [
  { balance: 900, balanceSheetLine: null, id: 1, name: "Cash on Hand" },
  { balance: 600, balanceSheetLine: "loan_payable", id: 2, name: "City Loan" },
  { balance: 300, balanceSheetLine: "loan_payable", id: 3, name: "SME-Loan" },
  { balance: 50, balanceSheetLine: "fixed_assets", id: 4, name: "Equipment" },
];
const cash = (entry: string, signedAmount: number, description: string) => ({
  accountId: 1,
  description,
  entry,
  signedAmount,
});

test("the day after the last day of a month or a year", () => {
  assert.equal(dayAfter("2026-11-30"), "2026-12-01");
  assert.equal(dayAfter("2026-12-31"), "2027-01-01");
});

test("what came in and went out of an account adds up", () => {
  const moved = movedPerAccount(
    [cash("a", 100.1, "Money In | Name: X"), cash("b", -30.2, "Money Out")],
    accounts,
  );
  assert.deepEqual([...moved], [[1, 69.9]]);
});

test("a loan written on the cash side only moves the loan too", () => {
  const moved = movedPerAccount(
    [cash("a", 600, "Loan received | Lender: Y | Loans: City Loan (shop)")],
    accounts,
  );
  assert.deepEqual(
    [...moved],
    [
      [1, 600],
      [2, 600],
    ],
  );
});

test("one amount for two loans is shared by what each still holds", () => {
  const moved = movedPerAccount(
    [cash("a", 900, "Loan received | Loans: City Loan (a), SME-Loan (b)")],
    accounts,
  );
  assert.deepEqual(
    [...moved],
    [
      [1, 900],
      [2, 600],
      [3, 300],
    ],
  );
});

test("a fixed asset takes from cash and adds to the asset", () => {
  const moved = movedPerAccount(
    [cash("a", -50, "Fixed asset purchase | Assets: Freezer (Equipment)")],
    accounts,
  );
  assert.deepEqual(
    [...moved],
    [
      [1, -50],
      [4, 50],
    ],
  );
});
