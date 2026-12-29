import assert from "node:assert/strict";
import test from "node:test";
import { pickProfileAddresses } from "./profile-addresses";

const row = (id: number, label: string, isDefault = false) => ({
  id,
  label,
  isDefault,
});
const ids = (rows: ReturnType<typeof row>[]) => {
  const { home, delivery } = pickProfileAddresses(rows);
  return [home?.id ?? null, delivery?.id ?? null];
};

test("no saved address leaves both tabs empty", () => {
  assert.deepEqual(ids([]), [null, null]);
});

test("Home and Delivery go to their own tab", () => {
  assert.deepEqual(ids([row(1, "Delivery"), row(2, "home ")]), [2, 1]);
});

test("an older Office address is shown under Delivery, never under Home", () => {
  assert.deepEqual(ids([row(1, "Office", true)]), [null, 1]);
  assert.deepEqual(ids([row(1, "Home"), row(2, "Office")]), [1, 2]);
});

test("without a Delivery address the default one is shown there", () => {
  assert.deepEqual(
    ids([row(1, "Office", true), row(2, "Other"), row(3, "Home")]),
    [3, 1],
  );
});

test("a second Home address is shown under Delivery", () => {
  assert.deepEqual(ids([row(1, "Home", true), row(2, "Home")]), [2, 1]);
});

test("changing the default does not swap the tabs", () => {
  const rows = [row(1, "Home", true), row(2, "Home"), row(3, "Delivery")];
  const before = ids(rows);
  rows[0]!.isDefault = false;
  rows[2]!.isDefault = true;
  assert.deepEqual(ids(rows), before);
});
