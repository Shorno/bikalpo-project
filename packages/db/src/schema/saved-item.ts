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
import { cylinderSaleModeEnum } from "./cart";
import { product } from "./product";
import { productVariant } from "./product-variant";

/**
 * A product a consumer saved to buy later. The same size from the same
 * seller, as New or Exchange, is one saved row.
 */
export const savedItem = pgTable(
  "saved_item",
  {
    id: serial("id").primaryKey(),
    consumerId: text("consumer_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => product.id, { onDelete: "cascade" }),
    variantId: integer("variant_id").references(() => productVariant.id, {
      onDelete: "cascade",
    }),
    /** Shop the consumer saved the product from; null for a catalog product. */
    shopId: text("shop_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    quantity: integer("quantity").notNull().default(1),
    cylinderSaleMode: cylinderSaleModeEnum("cylinder_sale_mode")
      .default("new")
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("savedItem_consumerId_idx").on(table.consumerId),
    index("savedItem_productId_idx").on(table.productId),
    index("savedItem_variantId_idx").on(table.variantId),
    index("savedItem_shopId_idx").on(table.shopId),
  ],
);

export const savedItemRelations = relations(savedItem, ({ one }) => ({
  consumer: one(user, {
    fields: [savedItem.consumerId],
    references: [user.id],
    relationName: "consumerSavedItems",
  }),
  product: one(product, {
    fields: [savedItem.productId],
    references: [product.id],
  }),
  variant: one(productVariant, {
    fields: [savedItem.variantId],
    references: [productVariant.id],
  }),
  shop: one(user, {
    fields: [savedItem.shopId],
    references: [user.id],
    relationName: "savedItemShop",
  }),
}));

export type SavedItem = typeof savedItem.$inferSelect;
export type NewSavedItem = typeof savedItem.$inferInsert;
