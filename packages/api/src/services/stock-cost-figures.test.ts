import assert from "node:assert/strict";
import { test } from "node:test";
import {
  landedCosts,
  type StockMove,
  stockCostFigures,
} from "./stock-cost-figures";

const day = (number: number) => new Date(Date.UTC(2026, 11, number));
const CYLINDER = 25;
const sum = (rows: Array<{ amount: number }>) =>
  Number(rows.reduce((total, row) => total + row.amount, 0).toFixed(3));
const bought = (at: number, quantity: number, cost: number, line = "b") =>
  ({
    at: day(at),
    cost,
    kind: "bought",
    line,
    quantity,
    variantId: CYLINDER,
  }) satisfies StockMove;
const sold = (at: number, quantity: number, line = "s") =>
  ({
    at: day(at),
    kind: "sold",
    line,
    quantity,
    variantId: CYLINDER,
  }) satisfies StockMove;
/** What is left in the stock, in taka. */
const inventory = (figures: ReturnType<typeof stockCostFigures>) =>
  Number((sum(figures.purchases) - sum(figures.costs)).toFixed(3));

test("the client's example: four cylinders bought, then sold", () => {
  // 8,260 less 826 discount, plus 371.70 tax and 80 delivery.
  const [line] = landedCosts(7885.7, [{ price: 8260, quantity: 4 }]);
  assert.equal((line?.cost ?? 0) / 4, 1971.425);
  const purchase = bought(24, 4, line?.cost ?? 0);

  const before = stockCostFigures([purchase]);
  assert.equal(sum(before.costs), 0);
  assert.equal(inventory(before), 7885.7);

  const after = stockCostFigures([purchase, sold(26, 4)]);
  assert.equal(sum(after.costs), 7885.7);
  assert.equal(inventory(after), 0);
  assert.equal((8369.2 - sum(after.costs)).toFixed(2), "483.50");
  assert.deepEqual(after.missing, []);
});

test("the oldest price is used first", () => {
  const figures = stockCostFigures([
    sold(5, 3),
    bought(1, 2, 200, "old"),
    bought(2, 5, 1000, "new"),
  ]);
  // Two at 100, then one at 200.
  assert.equal(sum(figures.costs), 400);
  assert.equal(inventory(figures), 800);
});

test("a delivery is shared over the lines by their price", () => {
  assert.deepEqual(
    landedCosts(1100, [
      { price: 750, quantity: 1 },
      { price: 250, quantity: 5 },
    ]).map((line) => line.cost),
    [825, 275],
  );
  // Free goods still share what was paid.
  assert.equal(landedCosts(60, [{ price: 0, quantity: 3 }])[0]?.cost, 60);
});

test("a returned sale takes its cost back and is sold again first", () => {
  const moves: StockMove[] = [
    bought(1, 1, 100, "old"),
    bought(2, 1, 300, "new"),
    sold(3, 1),
    {
      at: day(4),
      kind: "sale_return",
      line: "s",
      quantity: 1,
      variantId: CYLINDER,
    },
  ];
  const returned = stockCostFigures(moves);
  assert.equal(sum(returned.costs), 0);
  assert.equal(inventory(returned), 400);
  assert.deepEqual(
    returned.costs.map((row) => row.at.getUTCDate()),
    [3, 4],
  );
  assert.equal(
    sum(stockCostFigures([...moves, sold(5, 1, "again")]).costs),
    100,
  );
});

test("goods sent back leave the stock; an unreturned delivery is a cost", () => {
  const figures = stockCostFigures([
    bought(1, 5, 500, "older"),
    bought(2, 2, 420, "line"),
    {
      at: day(3),
      kind: "purchase_return",
      line: "line",
      quantity: 1,
      value: 200,
      variantId: CYLINDER,
    },
  ]);
  assert.equal(sum(figures.purchases), 720);
  // 210 with its delivery, 200 given back.
  assert.equal(sum(figures.costs), 10);
  assert.equal(inventory(figures), 710);
});

test("goods sold before their purchase was entered get its cost", () => {
  const early = [sold(1, 3)];
  assert.deepEqual(stockCostFigures(early).missing, [
    { quantity: 3, variantId: CYLINDER },
  ]);
  const figures = stockCostFigures([...early, bought(4, 10, 1000)]);
  assert.deepEqual(figures.missing, []);
  assert.equal(sum(figures.costs), 300);
  assert.equal(figures.costs[0]?.at.getUTCDate(), 1);
  assert.equal(inventory(figures), 700);
});

test("damaged stock is a cost, stock found again takes it back", () => {
  const lost: StockMove = {
    at: day(2),
    kind: "lost",
    quantity: 2,
    variantId: CYLINDER,
  };
  const figures = stockCostFigures([bought(1, 4, 400), lost]);
  assert.deepEqual(figures.costs, [{ amount: 200, at: day(2), kind: "lost" }]);
  const found = stockCostFigures([
    bought(1, 4, 400),
    lost,
    { ...lost, at: day(3), kind: "found" },
  ]);
  assert.equal(sum(found.costs), 0);
  assert.equal(inventory(found), 400);
});

test("another product's stock is never used", () => {
  const figures = stockCostFigures([
    { ...bought(1, 4, 400), variantId: 99 },
    sold(2, 1),
  ]);
  assert.equal(sum(figures.costs), 0);
  assert.equal(figures.missing[0]?.variantId, CYLINDER);
});

const EMPTY = 1500;

test("bought with the bottle, sold on Exchange: the empty is stock", () => {
  // Bought New at 2,800, sold on Exchange at 2,135 (New price 3,635).
  const moves: StockMove[] = [
    bought(1, 1, 2800),
    { ...sold(2, 1), empties: EMPTY },
  ];
  const figures = stockCostFigures(moves);
  assert.equal(sum(figures.costs), 1300);
  // As much profit as the New price gives: 3,635 - 2,800.
  assert.equal(2135 - sum(figures.costs), 835);
  assert.equal(inventory(figures), EMPTY);

  const returned = stockCostFigures([
    ...moves,
    {
      ...sold(3, 1),
      empties: EMPTY,
      kind: "sale_return",
    },
  ]);
  assert.equal(sum(returned.costs), 0);
  assert.equal(inventory(returned), 2800);
});

test("the client's example is the same with its empties", () => {
  // He buys and sells on Exchange: an empty given for every one received.
  const purchase = { ...bought(24, 4, 7885.7), empties: 4 * EMPTY };
  assert.equal(inventory(stockCostFigures([purchase])), 7885.7);
  const after = stockCostFigures([
    purchase,
    { ...sold(26, 4), empties: 4 * EMPTY },
  ]);
  assert.equal(sum(after.costs), 7885.7);
  assert.equal(inventory(after), 0);
});

test("bought on Exchange, sold New: the bottle is gone too", () => {
  const figures = stockCostFigures([
    { ...bought(1, 1, 2065), empties: EMPTY },
    sold(2, 1),
  ]);
  assert.equal(sum(figures.costs), 3565);
});

test("an Exchange purchase sent back costs nothing", () => {
  const figures = stockCostFigures([
    { ...bought(1, 2, 4130), empties: 2 * EMPTY },
    {
      ...bought(2, 1, 0),
      empties: EMPTY,
      kind: "purchase_return",
      value: 2065,
    },
  ]);
  assert.equal(sum(figures.costs), 0);
  assert.equal(inventory(figures), 2065);
});
