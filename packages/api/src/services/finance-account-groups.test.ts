import assert from "node:assert/strict";
import test from "node:test";

import {
  type GroupableAccount,
  type GroupablePayment,
  groupFinanceAccounts,
  isPosLedgerMirror,
  mergeRowsByLabel,
  renameInDescription,
  resolveLedgerRowTargets,
  uniquePaymentAccounts,
} from "./finance-account-groups";

function account(
  input: Partial<GroupableAccount> & { id: number; name: string },
): GroupableAccount {
  return {
    accountType: "asset",
    code: `code-${input.id}`,
    currentBalance: "0.00",
    ownerId: null,
    sortOrder: input.id,
    ...input,
  };
}

function payment(
  input: Partial<GroupablePayment> & {
    financeAccountId: number;
    id: number;
    name: string;
  },
): GroupablePayment {
  return { currentBalance: "0.00", isDefault: false, ...input };
}

test("a default account and the owner's copies are one row", () => {
  const groups = groupFinanceAccounts(
    [
      account({ code: "supplier-advance", id: 1, name: "Supplier Advance" }),
      account({
        code: "custom-1",
        currentBalance: "34050",
        id: 50,
        name: "Supplier Advance",
        ownerId: "shop",
      }),
      account({
        code: "supplier-advance",
        currentBalance: "5000",
        id: 51,
        name: "supplier  advance",
        ownerId: "shop",
      }),
    ],
    [],
  );

  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.primary.id, 51);
  assert.equal(groups[0]?.balance, 39050);
  assert.deepEqual(groups[0]?.memberIds, [1, 50, 51]);
});

test("a shared balance is never shown, the owner's payment account is", () => {
  const [cash] = groupFinanceAccounts(
    [
      account({ currentBalance: "-167190", id: 1, name: "Cash on Hand" }),
      account({ id: 60, name: "Cash on Hand", ownerId: "shop" }),
    ],
    [
      payment({
        currentBalance: "38470",
        financeAccountId: 1,
        id: 7,
        isDefault: true,
        name: "Cash on Hand",
      }),
      payment({ financeAccountId: 60, id: 8, name: "Cash on Hand" }),
    ],
  );

  assert.equal(cash?.balance, 38470);
  assert.equal(cash?.primary.id, 1);
  assert.equal(
    groupFinanceAccounts(
      [account({ currentBalance: "999", id: 2, name: "Inventory" })],
      [],
    )[0]?.balance,
    0,
  );
});

test("the same name with another type stays its own account", () => {
  const groups = groupFinanceAccounts(
    [
      account({ id: 1, name: "Interest" }),
      account({ accountType: "expense", id: 2, name: "Interest" }),
    ],
    [],
  );
  assert.equal(groups.length, 2);
});

test("Cash on Hand is first, then account type order", () => {
  const names = groupFinanceAccounts(
    [
      account({ accountType: "expense", id: 1, name: "Shop Rent" }),
      account({ id: 2, name: "Bank Account" }),
      account({ id: 3, name: "Cash on Hand", sortOrder: 99 }),
      account({ accountType: "liability", id: 4, name: "Business Loan" }),
    ],
    [],
  ).map((group) => group.name);
  assert.deepEqual(names, [
    "Cash on Hand",
    "Bank Account",
    "Business Loan",
    "Shop Rent",
  ]);
});

test("a payment account name shows once in pickers, default first", () => {
  const rows = uniquePaymentAccounts([
    { ...payment({ financeAccountId: 60, id: 8, name: "Cash on Hand" }), type: "cash" },
    {
      ...payment({
        currentBalance: "100",
        financeAccountId: 1,
        id: 7,
        isDefault: true,
        name: "Cash on Hand",
      }),
      type: "cash",
    },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.id, 7);
  assert.equal(rows[0]?.currentBalance, "100.00");
});

const lookup = {
  accountById: (id: number) =>
    ({
      1: { name: "Cash on Hand", ownerId: null },
      7: { name: "Utility Bills", ownerId: "shop" },
    })[id],
  // Payment account 7 has the same id as the expense account.
  paymentById: (id: number) => (id === 7 ? { name: "Cash on Hand" } : undefined),
  paymentIdByName: (name: string) => (name === "Cash on Hand" ? 7 : undefined),
};

test("a paid bill is in the expense account and the payment account", () => {
  assert.deepEqual(
    resolveLedgerRowTargets(
      {
        description:
          "Bill paid | Supplier: DESCO | Account: Utility Bills | Payment account: Cash on Hand",
        referenceId: 7,
        referenceType: "adjustment",
      },
      lookup,
    ),
    { financeAccountIds: [7], paymentAccountIds: [7] },
  );
});

test("a due bill is not in the payment account with the same id", () => {
  assert.deepEqual(
    resolveLedgerRowTargets(
      {
        description: "Bill due | Account: Utility Bills",
        referenceId: 7,
        referenceType: "adjustment",
      },
      lookup,
    ),
    { financeAccountIds: [7], paymentAccountIds: [] },
  );
});

test("an expense id is never read as an account id", () => {
  assert.deepEqual(
    resolveLedgerRowTargets(
      {
        description: "Expense: Tea (Food)",
        referenceId: 7,
        referenceType: "expense",
      },
      lookup,
    ),
    { financeAccountIds: [], paymentAccountIds: [] },
  );
});

test("entries never land on a shared account the owner doesn't hold", () => {
  assert.deepEqual(
    resolveLedgerRowTargets(
      {
        description: "Opening entry",
        referenceId: 1,
        referenceType: "adjustment",
      },
      lookup,
    ),
    { financeAccountIds: [], paymentAccountIds: [] },
  );
});

test("wholesaler POS ledger rows are recognised as copies", () => {
  assert.equal(
    isPosLedgerMirror({
      description: "Warehouse POS sale INV-1 | Wholesale Sales",
      entryType: "sale",
    }),
    true,
  );
  assert.equal(
    isPosLedgerMirror({ description: "Product sale", entryType: "sale" }),
    false,
  );
});

test("report rows with one label are added up", () => {
  assert.deepEqual(
    mergeRowsByLabel([
      { amount: 10, label: "Cash on Hand" },
      { amount: 5, label: "cash on hand" },
      { amount: 1, label: "Bank" },
    ]),
    [
      { amount: 15, label: "Cash on Hand" },
      { amount: 1, label: "Bank" },
    ],
  );
});

test("a rename changes only the account named in an entry", () => {
  assert.equal(
    renameInDescription(
      "Money Out | Account: City Bank | Description: City Bank | Cash/Bank: Cash on Hand",
      "City Bank",
      "City, Mirpur",
    ),
    "Money Out | Account: City, Mirpur | Description: City Bank | Cash/Bank: Cash on Hand",
  );
});

test("a transfer to a renamed bank stays in that bank's history", () => {
  const targets = (accountName: string) =>
    resolveLedgerRowTargets(
      {
        description: `Money Out | Account: ${accountName} | Cash/Bank: Cash on Hand`,
        referenceId: 9,
        referenceType: "adjustment",
      },
      {
        accountById: () => ({
          alsoNamed: ["City, Mirpur", "City"],
          name: "City Bank",
          ownerId: null,
        }),
        paymentById: () => undefined,
        paymentIdByName: () => undefined,
      },
    ).financeAccountIds;
  assert.deepEqual(targets("City, Mirpur"), [9]);
  assert.deepEqual(targets("City"), [9]);
  assert.deepEqual(targets("Another Bank"), []);
});
