import { relations, sql } from "drizzle-orm";
import {
    boolean,
    decimal,
    index,
    integer,
    jsonb,
    pgEnum,
    pgTable,
    serial,
    text,
    timestamp,
    uniqueIndex,
    varchar,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";
import { catalogVariant } from "./catalog-variant";
import { cylinderSaleModeEnum } from "./cart";
import { product } from "./product";
import { productVariant } from "./product-variant";

// Order status enum
/** A file the buyer attached to a purchase order as proof. */
export type PurchaseOrderProof = {
    url: string;
    name: string;
    kind: "pdf" | "image";
    size: number;
    uploadedAt: string;
};

export const orderStatusEnum = pgEnum("order_status", [
    "pending",
    "approved",
    "ready_for_dispatch",
    "partially_invoiced",
    "invoiced",
    "matching_shop",
    "negotiating",
    "confirmed",
    "processing",
    "delivered",
    "returned",
    "cancelled",
]);

// Payment status enum
export const paymentStatusEnum = pgEnum("payment_status", [
    "pending",
    "partial",
    "paid",
    "failed",
    "partially_refunded",
    "refunded",
]);

export const orderDeliveryModeEnum = pgEnum("order_delivery_mode", [
    "self_pickup",
    "courier",
]);

export const orderPaymentPlanEnum = pgEnum("order_payment_plan", [
    "pay_now",
    "partial",
    "pay_later",
]);

// B2B order type enum (B2B = shop buying from admin, B2C = consumer buying from shop)
export const b2bOrderTypeEnum = pgEnum("b2b_order_type", ["b2b", "b2c"]);

// Operational source used by order management queues
export const orderSourceEnum = pgEnum("order_source", [
    "direct",
    "salesman",
    "estimate",
    "pre_order",
]);

export const openOrderOutcomeEnum = pgEnum("open_order_outcome", [
    "consumer_cancelled",
    "no_offers",
    "selection_expired",
]);

// Payment method enum
export const paymentMethodEnum = pgEnum("payment_method", [
    "cash_on_delivery",
    "bkash",
    "nagad",
    "bank_transfer",
    "card",
]);

export const order = pgTable(
    "order",
    {
        id: serial("id").primaryKey(),
        orderNumber: text("order_number").notNull().unique(),
        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),

        // Order type: b2b (shop→admin wholesale) or b2c (consumer→shop retail)
        orderType: b2bOrderTypeEnum("order_type").default("b2c").notNull(),
        orderSource: orderSourceEnum("order_source").default("direct").notNull(),

        // For B2C orders: which shop this order is placed with (null = B2B/admin)
        shopId: text("shop_id").references(() => user.id, { onDelete: "set null" }),

        // For warehouse orders: which warehouse this order is placed with
        warehouseId: text("warehouse_id").references(() => user.id, {
            onDelete: "set null",
        }),

        // === Open Order fields ===
        /** True if this is an open order (no shop pre-selected) */
        isOpenOrder: boolean("is_open_order").default(false).notNull(),
        /** Parent order ID for sub-orders (null = parent or normal order) */
        parentOrderId: integer("parent_order_id"),
        /** Category group label for sub-orders (e.g. "Fresh Grocery") */
        subOrderLabel: text("sub_order_label"),
        /** Broadcast deadline — all bids must be in by this time */
        broadcastExpiresAt: timestamp("broadcast_expires_at"),
        /** Consumer deadline for explicitly accepting one frozen offer */
        selectionExpiresAt: timestamp("selection_expires_at"),
        /** Stable terminal reason for a cancelled open-order request */
        openOrderOutcome: openOrderOutcomeEnum("open_order_outcome"),

        // === Area & Location tracking ===
        /** The area the consumer placed the order from */
        consumerAreaId: integer("consumer_area_id"),
        /** The area that was matched to serve the order */
        matchedAreaId: integer("matched_area_id"),
        /** Consumer's latitude at order time */
        locationLat: text("location_lat"),
        /** Consumer's longitude at order time */
        locationLng: text("location_lng"),

        // Order totals
        subtotal: decimal("subtotal", { precision: 10, scale: 2 }).notNull(),
        shippingCost: decimal("shipping_cost", { precision: 10, scale: 2 }).default("0").notNull(),
        discount: decimal("discount", { precision: 10, scale: 2 }).default("0").notNull(),
        total: decimal("total", { precision: 10, scale: 2 }).notNull(),
        productDiscount: decimal("product_discount", {
            precision: 10,
            scale: 2,
        }).default("0").notNull(),
        couponDiscount: decimal("coupon_discount", {
            precision: 10,
            scale: 2,
        }).default("0").notNull(),
        rewardDiscount: decimal("reward_discount", {
            precision: 10,
            scale: 2,
        }).default("0").notNull(),
        taxAmount: decimal("tax_amount", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        deliveryFee: decimal("delivery_fee", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        shippingFee: decimal("shipping_fee", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        /** Other Charge the wholesaler adds when confirming the order. */
        otherCharge: decimal("other_charge", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        /**
         * Percentages for charges the wholesaler entered as a % (discount,
         * vat, delivery, other). A charge missing here was a fixed amount.
         */
        chargeRates: jsonb("charge_rates").$type<{
            discount?: number;
            vat?: number;
            delivery?: number;
            other?: number;
        }>(),
        paidAmount: decimal("paid_amount", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        dueAmount: decimal("due_amount", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        returnAmount: decimal("return_amount", { precision: 10, scale: 2 })
            .default("0")
            .notNull(),
        promotionCode: varchar("promotion_code", { length: 40 }),

        // Pending price change (admin changed price while order was pending)
        previousTotal: decimal("previous_total", { precision: 10, scale: 2 }),
        totalPriceChangedAt: timestamp("total_price_changed_at"),

        // Locked at confirmation – customer always sees these for confirmed+ orders
        confirmedSubtotal: decimal("confirmed_subtotal", {
            precision: 10,
            scale: 2,
        }),
        confirmedTotal: decimal("confirmed_total", { precision: 10, scale: 2 }),

        // Status
        status: orderStatusEnum("status").default("pending").notNull(),
        paymentStatus: paymentStatusEnum("payment_status").default("pending").notNull(),
        paymentMethod: paymentMethodEnum("payment_method").default("cash_on_delivery"),
        paymentPlan: orderPaymentPlanEnum("payment_plan")
            .default("pay_later")
            .notNull(),
        paymentDueAt: timestamp("payment_due_at"),
        creditDays: integer("credit_days"),

        // Checkout snapshot and retry protection
        deliveryMode: orderDeliveryModeEnum("delivery_mode")
            .default("courier")
            .notNull(),
        checkoutQuoteVersion: varchar("checkout_quote_version", { length: 80 }),
        checkoutQuoteExpiresAt: timestamp("checkout_quote_expires_at"),
        checkoutIdempotencyKey: varchar("checkout_idempotency_key", {
            length: 100,
        }),

        // Shipping address
        shippingName: text("shipping_name").notNull(),
        shippingPhone: text("shipping_phone").notNull(),
        shippingEmail: text("shipping_email"),
        shippingAddress: text("shipping_address").notNull(),
        shippingCity: text("shipping_city").notNull(),
        shippingArea: text("shipping_area"),
        shippingPostalCode: text("shipping_postal_code"),

        // Invoice/contact information is immutable once the order is placed.
        invoiceName: text("invoice_name"),
        invoicePhone: text("invoice_phone"),
        invoiceEmail: text("invoice_email"),

        // Notes
        customerNote: text("customer_note"),
        adminNote: text("admin_note"),
        /** Proof documents (PDF / photo) the buyer attaches to a purchase order. */
        buyerProofs: jsonb("buyer_proofs")
            .$type<PurchaseOrderProof[]>()
            .notNull()
            .default(sql`'[]'::jsonb`),

        // === Delivery Tracking ===
        /** Courier / logistics tracking ID */
        trackingId: varchar("tracking_id", { length: 100 }),
        /** Delivery rider name */
        riderName: varchar("rider_name", { length: 150 }),
        /** Delivery rider phone number */
        riderPhone: varchar("rider_phone", { length: 20 }),

        // Timestamps
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at")
            .defaultNow()
            .$onUpdate(() => new Date())
            .notNull(),
        confirmedAt: timestamp("confirmed_at"),
        shippedAt: timestamp("shipped_at"),
        deliveredAt: timestamp("delivered_at"),
        /** When the shop owner confirmed receipt */
        receivedAt: timestamp("received_at"),
        /** Filled warehouse stock reservation was permanently consumed. */
        sellerStockConsumedAt: timestamp("seller_stock_consumed_at"),
        cancelledAt: timestamp("cancelled_at"),
        /**
         * Client rules 2026-12-20: "cancelled" (buyer, before Accept),
         * "cancel_order" (after Accept or invoice), "rejected" (seller).
         */
        cancelKind: varchar("cancel_kind", { length: 20 }),
        adminModifiedAt: timestamp("admin_modified_at"),
        /** When the warehouse/wholesaler modified the order */
        modifiedByWarehouseAt: timestamp("modified_by_warehouse_at"),

        // === Modification Acceptance ===
        /** When the retailer accepted wholesaler modifications */
        modificationAcceptedAt: timestamp("modification_accepted_at"),
        /** When the retailer rejected wholesaler modifications */
        modificationRejectedAt: timestamp("modification_rejected_at"),

        // === Processing Sub-stages (timestamps, not enum) ===
        processingStartedAt: timestamp("processing_started_at"),
        packingStartedAt: timestamp("packing_started_at"),
        readyAt: timestamp("ready_at"),
    },
    (table) => [
        index("order_userId_idx").on(table.userId),
        index("order_status_idx").on(table.status),
        index("order_orderNumber_idx").on(table.orderNumber),
        index("order_orderType_idx").on(table.orderType),
        index("order_orderSource_idx").on(table.orderSource),
        index("order_shopId_idx").on(table.shopId),
        index("order_openOrder_deadlines_idx").on(
            table.isOpenOrder,
            table.status,
            table.broadcastExpiresAt,
            table.selectionExpiresAt,
        ),
        uniqueIndex("order_one_active_open_request_per_user_idx")
            .on(table.userId)
            .where(
                sql`${table.isOpenOrder} = true AND ${table.status} IN ('matching_shop', 'negotiating')`,
            ),
        uniqueIndex("order_checkout_idempotency_unique")
            .on(table.checkoutIdempotencyKey)
            .where(sql`${table.checkoutIdempotencyKey} IS NOT NULL`),
    ],
);

export const orderItem = pgTable(
    "order_item",
    {
        id: serial("id").primaryKey(),
        orderId: integer("order_id")
            .notNull()
            .references(() => order.id, { onDelete: "cascade" }),
        productId: integer("product_id")
            .notNull()
            .references(() => product.id, { onDelete: "restrict" }),
        variantId: integer("variant_id").references(() => productVariant.id, {
            onDelete: "set null",
        }),

        // Product snapshot at time of order
        productName: text("product_name").notNull(),
        productImage: text("product_image").notNull(),
        productSize: text("product_size").notNull(),

        quantity: integer("quantity").notNull(),
        unitPrice: decimal("unit_price", { precision: 10, scale: 2 }).notNull(),
        totalPrice: decimal("total_price", { precision: 10, scale: 2 }).notNull(),

        // === Retailer LPG cylinder sale snapshot ===
        /** Exchange/New choice locked at order placement. */
        cylinderSaleMode: cylinderSaleModeEnum("cylinder_sale_mode")
            .default("new")
            .notNull(),
        /** Listed New price before any exchange credit. */
        newUnitPrice: decimal("new_unit_price", { precision: 10, scale: 2 }),
        /** Immutable per-unit Exchange Credit used at checkout and handoff. */
        exchangeCreditAmount: decimal("exchange_credit_amount", {
            precision: 10,
            scale: 2,
        }).default("0").notNull(),
        /** Empty cylinders the customer is expected to bring. */
        expectedEmptyPackQty: integer("expected_empty_pack_qty").default(0).notNull(),
        /** Exact-match empties accepted during the completed handoff. */
        collectedEmptyPackQty: integer("collected_empty_pack_qty").default(0).notNull(),
        /** Missing expected empties explicitly converted from Exchange to New. */
        convertedToNewQty: integer("converted_to_new_qty").default(0).notNull(),

        // === Supplier Modification Fields ===
        /** Modified quantity set by warehouse (null = no change) */
        modifiedQty: integer("modified_qty"),
        /** Modified unit price set by warehouse (null = no change) */
        modifiedUnitPrice: decimal("modified_unit_price", {
            precision: 10,
            scale: 2,
        }),

        // === Partial Delivery Tracking ===
        /** How many units have been delivered so far for this item */
        deliveredQty: integer("delivered_qty").default(0),
        // Units returned by cancelling an invoice (client 2026-12-18): closed,
        // never invoiced again; the order finishes once delivered + returned
        // covers the accepted quantity.
        returnedQty: integer("returned_qty").default(0).notNull(),
        /** Quantity explicitly confirmed by the buyer at receipt */
        receivedQty: integer("received_qty"),

        // === B2B → B2C Conversion Fields ===

        /** Supply mode selected by shop: "loose" or "pack" */
        supplyMode: varchar("supply_mode", { length: 20 }),

        /** Target RETAIL variant for pack conversion (the 1KG/2KG/5KG variant) */
        targetVariantId: integer("target_variant_id").references(() => productVariant.id, {
            onDelete: "set null",
        }),

        /** Conversion result: pending | converted | failed */
        conversionStatus: varchar("conversion_status", { length: 20 }).default("pending"),

        /** Actual quantity received in shop inventory after conversion */
        convertedQty: decimal("converted_qty", { precision: 12, scale: 2 }),

        /** Immutable movement snapshot for unit-safe fulfillment. */
        quantityUnit: varchar("quantity_unit", { length: 20 }),
        inventoryUnit: varchar("inventory_unit", { length: 20 }),
        conversionFactor: decimal("conversion_factor", { precision: 12, scale: 4 }),
        inventoryQty: decimal("inventory_qty", { precision: 12, scale: 2 }),

        /** Canonical trade-item identity and immutable order-time identifiers. */
        catalogVariantId: integer("catalog_variant_id").references(() => catalogVariant.id, {
            onDelete: "restrict",
        }),
        globalSkuSnapshot: varchar("global_sku_snapshot", { length: 14 }),
        sourceSkuSnapshot: varchar("source_sku_snapshot", { length: 100 }),
        targetSkuSnapshot: varchar("target_sku_snapshot", { length: 100 }),

        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        index("orderItem_orderId_idx").on(table.orderId),
        index("orderItem_productId_idx").on(table.productId),
        index("orderItem_variantId_idx").on(table.variantId),
        index("orderItem_catalogVariantId_idx").on(table.catalogVariantId),
    ],
);

export const orderRelations = relations(order, ({ one, many }) => ({
    user: one(user, {
        fields: [order.userId],
        references: [user.id],
    }),
    items: many(orderItem),
}));

export const orderItemRelations = relations(orderItem, ({ one }) => ({
    order: one(order, {
        fields: [orderItem.orderId],
        references: [order.id],
    }),
    product: one(product, {
        fields: [orderItem.productId],
        references: [product.id],
    }),
    variant: one(productVariant, {
        fields: [orderItem.variantId],
        references: [productVariant.id],
    }),
    catalogVariant: one(catalogVariant, {
        fields: [orderItem.catalogVariantId],
        references: [catalogVariant.id],
    }),
}));

export type Order = typeof order.$inferSelect;
export type OrderItem = typeof orderItem.$inferSelect;
export type NewOrder = typeof order.$inferInsert;
export type NewOrderItem = typeof orderItem.$inferInsert;

export type OrderStatus = (typeof orderStatusEnum.enumValues)[number];
export type PaymentStatus = (typeof paymentStatusEnum.enumValues)[number];
export type PaymentMethod = (typeof paymentMethodEnum.enumValues)[number];
export type OrderDeliveryMode = (typeof orderDeliveryModeEnum.enumValues)[number];
export type OrderPaymentPlan = (typeof orderPaymentPlanEnum.enumValues)[number];
export type OrderType = (typeof b2bOrderTypeEnum.enumValues)[number];
export type OrderSource = (typeof orderSourceEnum.enumValues)[number];

export interface OrderWithItems extends Order {
    items: OrderItem[];
    user?: {
        id: string;
        name: string;
        email: string;
        phoneNumber: string | null;
        shopName: string | null;
    };
}
