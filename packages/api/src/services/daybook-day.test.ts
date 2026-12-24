import assert from "node:assert/strict";
import test from "node:test";

import {
  dayCloseDifference,
  dayCloseNumber,
  dhakaDayRange,
  ledgerEvents,
} from "./daybook-day";

const at = new Date("2026-12-22T05:30:10.000Z");
let id = 0;
const row = (
  description: string,
  amount: number,
  direction: "credit" | "debit" = "debit",
  entryType = "adjustment",
  createdAt = at,
) => ({ amount, createdAt, description, direction, entryType, id: ++id });

test("a Bangladesh day starts at 18:00 UTC the day before", () => {
  const { end, start } = dhakaDayRange("2026-12-22");
  assert.equal(start.toISOString(), "2026-12-21T18:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-22T18:00:00.000Z");
});

test("Money Out with several accounts is one line with the total", () => {
  const events = ledgerEvents([
    row("Money Out | Money Out No: M-1 | Name: Karim | Cash/Bank: Cash on Hand | Accounts: Shop Rent (Rent), Fuel (Fuel)", 10_000),
    row("Money Out | Money Out No: M-1 | Name: Karim | Account: Shop Rent", 8000),
    row("Money Out | Money Out No: M-1 | Name: Karim | Account: Fuel", 2000),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.amount, 10_000);
  assert.equal(events[0]?.flow, "out");
  assert.equal(events[0]?.reference, "Karim · M-1");
});

test("a due bill is one line and moves no money", () => {
  const events = ledgerEvents([
    row("Bill due | Supplier: Bashundara | Bill: INV-1 | Account: Utility Bills | Product: Utility Bill", 500),
    row("Bill due | Supplier: Bashundara | Bill: INV-1 | Account: Accounts Payable | Items: Utility Bill (Utility Bill)", 500, "credit"),
    row("Supplier bill tracker | Supplier: Bashundara | Bill: INV-1", 500, "credit"),
  ]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.kind, "bill");
  assert.equal(events[0]?.flow, "none");
  assert.equal(events[0]?.amount, 500);
});

test("cost of goods and POS mirror rows are not shown again", () => {
  const sale = "Product sale | Customer: Rahim | Sale: S-1 | Items: Oil (Oil)";
  const events = ledgerEvents([
    row(sale, 1200, "credit", "sale"),
    row(`${sale} | COGS`, 900, "debit", "sale"),
    row("Warehouse POS sale INV-1 | Payment account: Cash on Hand", 700, "credit", "sale"),
  ]);
  assert.deepEqual(
    events.map((event) => [event.label, event.amount, event.flow]),
    [["Sale", 1200, "in"]],
  );
});

test("two expenses at the same moment stay two lines", () => {
  const events = ledgerEvents([
    row("Expense: Tea (Office) | Payee: Stall | Payment account: Cash on Hand", 50, "debit", "expense"),
    row("Expense: Rent (Rent) | Payee: Stall | Payment account: Cash on Hand", 50, "debit", "expense"),
  ]);
  assert.deepEqual(events.map((event) => event.reference), [
    "Tea · Stall",
    "Rent · Stall",
  ]);
});

test("an entry saved with a date only has no time", () => {
  const [dated] = ledgerEvents([
    row("Money In | Money In No: M-2 | Accounts: Loan (Loan)", 5, "credit", "adjustment", new Date("2026-12-22T12:00:00.000")),
  ]);
  assert.equal(dated?.hasTime, false);
});

test("day close: short cash is an expense, extra cash lowers it", () => {
  assert.deepEqual(dayCloseDifference(950.1, 1000), {
    amount: 49.9,
    difference: -49.9,
    direction: "debit",
  });
  assert.equal(dayCloseDifference(1010, 1000).direction, "credit");
  assert.equal(dayCloseDifference(1000, 1000).amount, 0);
});

test("a day close difference reads as Cash Over & Short, once", () => {
  const number = dayCloseNumber("2026-12-22");
  assert.equal(number, "CLOSE-20261222");
  const events = ledgerEvents([
    row(`Money Out | Money Out No: ${number} | Name: Day close | Cash/Bank: Cash on Hand | Accounts: Discrepancy (Cash short)`, 50),
    row(`Money Out | Money Out No: ${number} | Name: Day close | Account: Discrepancy | Cash/Bank: Cash on Hand`, 50),
  ]);
  assert.deepEqual(
    events.map((event) => [event.label, event.amount, event.flow]),
    [["Cash Over & Short", 50, "out"]],
  );
});
