import { db } from "@bikalpo-project/db";
import { expense } from "@bikalpo-project/db/schema";
import { and, eq, like, sql } from "drizzle-orm";

import { localDateStamp } from "../utils/date";

/**
 * Expense numbers are EXP-YYYYMMDD-NNN and start at 001 each day in every
 * store. The next one follows the store's highest, not how many it has: a
 * deleted expense would otherwise hand out a number that is still in use.
 */
export async function nextExpenseSequence(ownerId: string) {
  const prefix = `EXP-${localDateStamp()}-`;
  const [row] = await db
    .select({
      highest: sql<
        number | null
      >`max(substring(${expense.expenseNumber} from '[0-9]+$')::int)`,
    })
    .from(expense)
    .where(
      and(
        eq(expense.ownerId, ownerId),
        like(expense.expenseNumber, `${prefix}%`),
      ),
    );

  return { nextSequence: (row?.highest ?? 0) + 1, prefix };
}

export function buildExpenseNumber(prefix: string, sequence: number) {
  return `${prefix}${String(sequence).padStart(3, "0")}`;
}
