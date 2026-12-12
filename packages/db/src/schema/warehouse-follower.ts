import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/**
 * A retailer shop or a wholesaler following a wholesaler (client review
 * 2026-12-12). Retailers may follow wholesalers; wholesalers may follow
 * other wholesalers; consumers never appear here (they follow retailers in
 * `shop_follower`).
 */
export const warehouseFollower = pgTable(
  "warehouse_follower",
  {
    /** The shop owner's or the wholesaler's user id. */
    followerId: text("follower_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    followerType: varchar("follower_type", { length: 20 })
      .$type<"shop" | "warehouse">()
      .notNull(),
    /** The followed wholesaler's user id. */
    warehouseId: text("warehouse_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.followerId, table.warehouseId],
      name: "warehouse_follower_pk",
    }),
    index("warehouseFollower_warehouseId_idx").on(table.warehouseId),
    check(
      "warehouse_follower_not_self",
      sql`${table.followerId} <> ${table.warehouseId}`,
    ),
  ],
);

export const warehouseFollowerRelations = relations(
  warehouseFollower,
  ({ one }) => ({
    follower: one(user, {
      fields: [warehouseFollower.followerId],
      references: [user.id],
      relationName: "warehouseFollows",
    }),
    warehouse: one(user, {
      fields: [warehouseFollower.warehouseId],
      references: [user.id],
      relationName: "warehouseFollowers",
    }),
  }),
);

export type WarehouseFollower = typeof warehouseFollower.$inferSelect;
