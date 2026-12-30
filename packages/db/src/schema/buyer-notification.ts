import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { order } from "./order";

/**
 * What a consumer is told about their orders, in the header bell.
 *
 * Rows are written by the database triggers in migration 0002, so every place
 * that changes an order is covered without calling anything. A new type is
 * added there, here and in the web app's `buyer-notifications.ts`.
 */
export type BuyerNotificationType =
  | "order_placed"
  | "order_accepted"
  | "order_changed"
  | "order_rejected"
  | "order_cancelled"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "order_delivered"
  | "order_returned"
  | "open_order_sent"
  | "offer_received"
  | "no_offers"
  | "offers_expired";

/** Postgres channel that gets the user's id when their notifications change. */
export const BUYER_NOTIFICATION_CHANNEL = "buyer_notification";

export const buyerNotification = pgTable(
  "buyer_notification",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").$type<BuyerNotificationType>().notNull(),
    orderId: integer("order_id")
      .notNull()
      .references(() => order.id, { onDelete: "cascade" }),
    /** The shop it is about; null while an open order has none. */
    shopId: text("shop_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    readAt: timestamp("read_at"),
  },
  (table) => [
    index("buyerNotification_user_idx").on(table.userId, table.id),
    index("buyerNotification_order_idx").on(table.orderId),
  ],
);

export const buyerNotificationRelations = relations(
  buyerNotification,
  ({ one }) => ({
    order: one(order, {
      fields: [buyerNotification.orderId],
      references: [order.id],
    }),
    shop: one(user, {
      fields: [buyerNotification.shopId],
      references: [user.id],
    }),
  }),
);
