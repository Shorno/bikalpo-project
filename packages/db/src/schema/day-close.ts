import {
  date,
  decimal,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { ledgerOwnerTypeEnum } from "./financial-ledger";

/**
 * Daybook Close Day (client Daybook.pdf, 2026-12-22): one row per business
 * per day. The difference between counted and system cash is posted to the
 * "Discrepancy" account under Other Expenses.
 */
export const dayClose = pgTable(
  "day_close",
  {
    id: serial("id").primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ownerType: ledgerOwnerTypeEnum("owner_type").notNull(),
    /** The day in Bangladesh, YYYY-MM-DD. */
    businessDate: date("business_date", { mode: "string" }).notNull(),
    /** Cash on Hand in the books when the day was closed. */
    systemCash: decimal("system_cash", { precision: 14, scale: 2 }).notNull(),
    countedCash: decimal("counted_cash", { precision: 14, scale: 2 }).notNull(),
    /** Counted minus system: below zero is a shortage. */
    difference: decimal("difference", { precision: 14, scale: 2 }).notNull(),
    closedById: text("closed_by_id").references(() => user.id, {
      onDelete: "set null",
    }),
    closedAt: timestamp("closed_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("dayClose_owner_date_unique").on(
      table.ownerId,
      table.ownerType,
      table.businessDate,
    ),
  ],
);

export type DayClose = typeof dayClose.$inferSelect;
