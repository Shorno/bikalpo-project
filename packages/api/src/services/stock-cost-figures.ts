/**
 * What the sold goods cost (client's Finincial impact.pdf, 2026-12-27).
 *
 * Bought stock is something the business owns, at its full cost: the price
 * less the discount, plus tax and the delivery in. Only when it is sold does
 * that cost become Cost of Goods Sold. Of the same product bought at two
 * prices, the oldest is sold first.
 *
 * LPG on Exchange (user 2026-12-27): the empty cylinder that changes hands is
 * stock too, at its Empty Pack Price. A sale brings one in, so the sale costs
 * that much less. A purchase gives one away, so the full cylinder cost its
 * price plus that empty.
 */

type Move = {
  at: Date;
  /** The product variant, which is his product code. Never the name. */
  variantId: number;
  quantity: number;
  /** What the empties that changed hands are worth, all together. */
  empties?: number;
};

export type StockMove =
  /** Bought. `line` is the order item it came with. */
  | (Move & { kind: "bought"; cost: number; line?: string })
  | (Move & { kind: "sold"; line: string })
  /** Damaged, expired, lost, or counted short. */
  | (Move & { kind: "lost" })
  /** Counted more than there was. */
  | (Move & { kind: "found" })
  /** A customer brought it back. */
  | (Move & { kind: "sale_return"; line: string })
  /** Sent back to the supplier, who took `value` off the bill. */
  | (Move & { kind: "purchase_return"; line: string; value: number });

export type DatedCost = { at: Date; amount: number; kind: "sold" | "lost" };

type Lot = { line?: string; quantity: number; unitCost: number };
/** What a sale or a loss took, for its return and for goods still unbilled. */
type Taken = {
  at: Date;
  kind: DatedCost["kind"];
  cost: number;
  costed: number;
  /** Sold before its purchase was entered. */
  waiting: number;
};

/** Below this a quantity is a rounding leftover. */
const NOTHING = 0.000_001;

/** Same moment: goods come in before they go out. */
const ORDER: Record<StockMove["kind"], number> = {
  bought: 0,
  found: 1,
  sale_return: 2,
  sold: 3,
  lost: 4,
  purchase_return: 5,
};

export function stockCostFigures(moves: StockMove[]) {
  const costs: DatedCost[] = [];
  /** What came into the stock and what the supplier took back, by date. */
  const purchases: Array<{ at: Date; amount: number }> = [];
  const lots = new Map<number, Lot[]>();
  const lastUnitCost = new Map<number, number>();
  const waiting = new Map<number, Taken[]>();
  const sold = new Map<string, Taken[]>();

  const lotsOf = (variantId: number) => {
    const known = lots.get(variantId);
    if (known) return known;
    const none: Lot[] = [];
    lots.set(variantId, none);
    return none;
  };
  /** Takes from the oldest, or first from the lots of one order line. */
  const take = (variantId: number, quantity: number, line?: string) => {
    const all = lotsOf(variantId);
    const own = line ? all.filter((lot) => lot.line === line) : [];
    let left = quantity;
    let cost = 0;
    for (const lot of [...own, ...all]) {
      if (left <= NOTHING) break;
      const part = Math.min(lot.quantity, left);
      lot.quantity -= part;
      left -= part;
      cost += part * lot.unitCost;
    }
    lots.set(
      variantId,
      all.filter((lot) => lot.quantity > NOTHING),
    );
    return { cost, left: left > NOTHING ? left : 0 };
  };
  const takeOut = (move: Move, kind: DatedCost["kind"], line?: string) => {
    const { cost, left } = take(move.variantId, move.quantity);
    if (move.empties) costs.push({ at: move.at, amount: -move.empties, kind });
    const taken = {
      at: move.at,
      kind,
      cost,
      costed: move.quantity - left,
      waiting: left,
    };
    if (cost !== 0) costs.push({ at: move.at, amount: cost, kind });
    if (left > 0) {
      waiting.set(move.variantId, [
        ...(waiting.get(move.variantId) ?? []),
        taken,
      ]);
    }
    if (line) sold.set(line, [...(sold.get(line) ?? []), taken]);
  };

  const inOrder = moves
    .filter((move) => move.quantity > 0)
    .sort(
      (left, right) =>
        left.at.getTime() - right.at.getTime() ||
        ORDER[left.kind] - ORDER[right.kind],
    );
  for (const move of inOrder) {
    switch (move.kind) {
      case "bought": {
        const unitCost = (move.cost + (move.empties ?? 0)) / move.quantity;
        purchases.push({ at: move.at, amount: move.cost });
        lastUnitCost.set(move.variantId, unitCost);
        let left = move.quantity;
        // Goods sold before this purchase was entered cost what it says, on
        // the day they were sold.
        for (const taken of waiting.get(move.variantId) ?? []) {
          const part = Math.min(taken.waiting, left);
          if (part <= NOTHING) continue;
          taken.waiting -= part;
          taken.costed += part;
          taken.cost += part * unitCost;
          left -= part;
          costs.push({
            at: taken.at,
            amount: part * unitCost,
            kind: taken.kind,
          });
        }
        if (left > NOTHING) {
          lotsOf(move.variantId).push({
            line: move.line,
            quantity: left,
            unitCost,
          });
        }
        break;
      }
      case "found": {
        // Worth what the product last cost; unknown when never bought.
        const unitCost = lastUnitCost.get(move.variantId);
        if (unitCost === undefined) break;
        costs.push({
          at: move.at,
          amount: -move.quantity * unitCost,
          kind: "lost",
        });
        lotsOf(move.variantId).push({ quantity: move.quantity, unitCost });
        break;
      }
      case "sold":
        takeOut(move, "sold", move.line);
        break;
      case "lost":
        takeOut(move, "lost");
        break;
      case "sale_return": {
        // Back at the cost it was sold at, and the next to be sold again. The
        // customer gets the empty back.
        if (move.empties) {
          costs.push({ at: move.at, amount: move.empties, kind: "sold" });
        }
        let left = move.quantity;
        for (const taken of sold.get(move.line) ?? []) {
          const unbilled = Math.min(taken.waiting, left);
          taken.waiting -= unbilled;
          left -= unbilled;
          const part = Math.min(taken.costed, left);
          if (part <= NOTHING) continue;
          const unitCost = taken.cost / taken.costed;
          taken.costed -= part;
          taken.cost -= part * unitCost;
          left -= part;
          costs.push({ at: move.at, amount: -part * unitCost, kind: "sold" });
          lotsOf(move.variantId).unshift({ quantity: part, unitCost });
        }
        break;
      }
      case "purchase_return": {
        const { cost } = take(move.variantId, move.quantity, move.line);
        purchases.push({ at: move.at, amount: -move.value });
        // The part the supplier did not give back, such as the delivery.
        const lost = cost - move.value - (move.empties ?? 0);
        if (lost !== 0) costs.push({ at: move.at, amount: lost, kind: "sold" });
        break;
      }
    }
  }

  const missing = [...waiting].flatMap(([variantId, rows]) => {
    const quantity = rows.reduce((sum, row) => sum + row.waiting, 0);
    return quantity > NOTHING ? [{ variantId, quantity }] : [];
  });
  return {
    costs,
    purchases,
    /** Sold with no purchase entered, so their cost is not known. */
    missing,
  };
}

/** Shares a bill's total over its lines, by their price. */
export function landedCosts<T extends { quantity: number; price: number }>(
  total: number,
  lines: T[],
) {
  const price = lines.reduce((sum, line) => sum + line.price, 0);
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  return lines.map((line) => ({
    ...line,
    cost:
      price > 0
        ? (total * line.price) / price
        : quantity > 0
          ? (total * line.quantity) / quantity
          : 0,
  }));
}
