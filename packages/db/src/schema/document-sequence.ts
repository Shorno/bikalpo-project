import { integer, pgTable, varchar } from "drizzle-orm/pg-core";

/**
 * Daily serials for document IDs (client's ID formats, 2026-12-04): one row
 * per prefix and day, such as "ORD-261204", whose value is the last serial
 * handed out. Bumped with one atomic upsert, so two documents made at the
 * same moment never share a serial.
 */
export const documentSequence = pgTable("document_sequence", {
  key: varchar("key", { length: 40 }).primaryKey(),
  value: integer("value").notNull().default(0),
});
