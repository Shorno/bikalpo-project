import assert from "node:assert/strict";
import { test } from "node:test";
import {
  carrySharedDetails,
  findLedgerEntry,
  isEditableLedgerRow,
  ledgerEntryAmounts,
} from "./ledger-entry";

const noon = new Date("2026-12-24T12:00:00");
const row = (id: number, amount: number, description: string) => ({
  amount,
  createdAt: noon,
  description,
  id,
});

// Two Money Out entries on the same day to the same person, without numbers.
const rows = [
  row(
    1,
    300,
    "Money Out | Name: Rony | Cash/Bank: Cash on Hand | Accounts: Rent (a), Tea (b)",
  ),
  row(
    2,
    200,
    "Money Out | Name: Rony | Account: Rent | Description: a | Cash/Bank: Cash on Hand",
  ),
  row(
    3,
    100,
    "Money Out | Name: Rony | Account: Tea | Description: b | Cash/Bank: Cash on Hand",
  ),
  row(
    4,
    50,
    "Money Out | Name: Rony | Cash/Bank: Cash on Hand | Accounts: Tea (c)",
  ),
  row(
    5,
    50,
    "Money Out | Name: Rony | Account: Tea | Description: c | Cash/Bank: Cash on Hand",
  ),
  row(
    6,
    80,
    "Bill due | Supplier: X | Bill: B-1 | Account: Desk | Product: Desk | Description: one",
  ),
  row(
    7,
    80,
    "Bill due | Supplier: X | Bill: B-1 | Account: Accounts Payable | Items: Desk (one)",
  ),
];
const ids = (id: number) => {
  const entry = findLedgerEntry(rows, id);
  return entry ? [entry.total.id, ...entry.lines.map((line) => line.id)] : null;
};

test("an entry is its total row and its own lines only", () => {
  assert.deepEqual(ids(1), [1, 2, 3]);
  assert.deepEqual(ids(3), [1, 2, 3]);
  assert.deepEqual(ids(5), [4, 5]);
  assert.deepEqual(ids(6), [7, 6]);
  assert.deepEqual(ids(7), [7, 6]);
  assert.equal(findLedgerEntry(rows.slice(1, 3), 2), null, "no total row");
});

test("changing one side changes the other by the same money", () => {
  const several = findLedgerEntry(rows, 3)!;
  assert.deepEqual(
    [...ledgerEntryAmounts(several, 3, 150)!],
    [
      [2, 200],
      [3, 150],
      [1, 350],
    ],
  );
  assert.equal(ledgerEntryAmounts(several, 1, 500), null);
  assert.deepEqual(ledgerEntryAmounts(several, 1, 300)?.get(1), 300);
  const single = findLedgerEntry(rows, 4)!;
  assert.deepEqual(
    [...ledgerEntryAmounts(single, 4, 70)!],
    [
      [5, 70],
      [4, 70],
    ],
  );
});

test("rows that hide their other side are not editable", () => {
  assert.equal(isEditableLedgerRow("Money In | Name: A"), true);
  assert.equal(
    isEditableLedgerRow("Expense: Rent (Rent) | Payment account: Cash"),
    true,
  );
  assert.equal(isEditableLedgerRow("Loan received | Lender: A"), false);
  assert.equal(
    isEditableLedgerRow("Supplier bill tracker | Supplier: A"),
    false,
  );
});

test("the other rows get the edited number, name and reference", () => {
  assert.equal(
    carrySharedDetails(
      "Money Out | Name: Rony | Reference: R1 | Cash/Bank: Cash | Accounts: Tea (c)",
      "Money Out | Money Out No: MO-1 | Name: Karim | Account: Tea | Description: d",
    ),
    "Money Out | Money Out No: MO-1 | Name: Karim | Cash/Bank: Cash | Accounts: Tea (c)",
  );
});
