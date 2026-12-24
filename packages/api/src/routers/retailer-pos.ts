import { creditPosExchangeEmptyPack } from "./helpers/empty-pack-stock";
import { db } from "@bikalpo-project/db";
import {
  inventory,
  invoice,
  invoiceItem,
  order,
  warehousePosCart as posCart,
  warehousePosCustomer as posCustomer,
  warehousePosPayment as posPayment,
  warehousePosSale as posSale,
  warehousePosSaleItem as posSaleItem,
  retailerOfferApplication,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import {
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";

import { shopPermissionProcedure } from "../index";
import {
  calculatePosCheckout,
  normalizePosPhone,
  type PosAdjustment,
  type PosOwner,
} from "../services/owner-pos";
import {
  createHeldCartReference,
  ensurePosWalkInCustomer,
  findOrCreatePosCustomer,
  nextRetailerReceiptNumber,
  ownerPosCatalogResponse,
  ownerColumns,
  posCartOwnerCondition,
  resolveOwnerPosSaleLines,
} from "../services/owner-pos-store";
import {
  posPaymentAccounts,
  resolveMoneyAccount,
} from "../services/owner-finance-accounts";
import { getProductDeliveryCost } from "../services/product-delivery-cost";
import { evaluateRetailerOffer } from "../services/retailer-offer-engine";
import { invoiceBalances } from "../services/invoice-balance";
import { getSaleDetail } from "../services/sale-detail";
import {
  saleCustomerCode,
  saleLocation,
  salePaymentLabel,
} from "../services/sale-info";
import { salesOverview } from "../services/sales-overview";
import {
  postRetailerPosSaleAccounting,
  voidRetailerPosSaleAccounting,
} from "../services/warehouse-pos-accounting";
import { shopTenantId } from "../shop-portal-scope";
import { dhakaDateString } from "../utils/date";

const adjustmentSchema = z.object({
  mode: z.enum(["fixed", "percentage"]),
  value: z.number().nonnegative(),
});

export const catalogFilterSchema = z.object({
  search: z.string().trim().max(120).optional(),
  typeId: z.number().int().optional(),
  categoryId: z.number().int().optional(),
  subCategoryId: z.number().int().optional(),
  coreProductId: z.number().int().optional(),
  brandId: z.number().int().optional(),
  pack: z.string().optional(),
});

export const cartItemSchema = z.object({
  variantId: z.number().int().positive(),
  quantity: z.number().positive(),
  expectedUnitPrice: z.number().nonnegative().optional(),
  // New, or Exchange for a cylinder (client 2026-12-20, item 18).
  saleMode: z.enum(["new", "exchange"]).default("new"),
});

// POS takes Cash, Bank or Online Payment (client 2026-12-20). Older sales may
// still carry bkash/nagad; they read as Online Payment.
const paymentMethodSchema = z.enum(["cash", "bank", "online"]);
const ONLINE_METHODS = new Set(["online", "bkash", "nagad"]);

function shopOwner(context: {
  session: { user: { id: string; role?: string | null } };
}): PosOwner {
  return { kind: "shop", id: shopTenantId(context.session.user) };
}

function money(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return (Number.isFinite(parsed) ? parsed : 0).toFixed(2);
}

function numeric(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function saleOwnerCondition(shopId: string) {
  return eq(posSale.shopId, shopId);
}

function adjustmentOrDefault(value?: PosAdjustment) {
  return value ?? { mode: "fixed" as const, value: 0 };
}

// Delivery switch on the POS (client 2026-12-20): a charge added to the total.
export const deliveryChargeSchema = z.number().min(0).max(1_000_000).optional();

export function calculateRetailerCheckout(
  input: Parameters<typeof calculatePosCheckout>[0],
) {
  try {
    return calculatePosCheckout(input);
  } catch (error) {
    throw new ORPCError("BAD_REQUEST", {
      message: error instanceof Error ? error.message : "Invalid POS totals",
    });
  }
}

export function assertExpectedPrices(
  requested: Array<{
    variantId: number;
    expectedUnitPrice?: number;
    saleMode?: "new" | "exchange";
  }>,
  lines: Array<{
    variantId: number;
    unitPrice: number;
    productName: string;
    saleMode: "new" | "exchange";
  }>,
) {
  for (const item of requested) {
    if (item.expectedUnitPrice === undefined) continue;
    const current = lines.find(
      (line) =>
        line.variantId === item.variantId &&
        line.saleMode === (item.saleMode ?? "new"),
    );
    if (
      current &&
      Math.abs(current.unitPrice - item.expectedUnitPrice) >= 0.005
    ) {
      throw new ORPCError("CONFLICT", {
        message: `Price changed for ${current.productName}. Refresh the cart before checkout.`,
      });
    }
  }
}

function paymentLabel(method: string | null | undefined) {
  if (method && ONLINE_METHODS.has(method)) return "Online Payment";
  if (method === "bank" || method === "bank_transfer") return "Bank";
  if (method === "due") return "Due";
  return "Cash";
}

function parseDate(value: string | undefined, endOfDay = false) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setHours(
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );
  return date;
}

async function getOwnedPosCustomer(shopId: string, customerId: number) {
  const customer = await db.query.warehousePosCustomer.findFirst({
    where: and(eq(posCustomer.id, customerId), eq(posCustomer.shopId, shopId)),
  });
  if (!customer) {
    throw new ORPCError("NOT_FOUND", { message: "POS Customer not found" });
  }
  return customer;
}

export const retailerPosRouter = {
  getBootstrap: shopPermissionProcedure("shop_pos", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/bootstrap",
      tags: ["Retailer POS"],
      summary: "Get retailer POS profile and defaults",
    })
    .input(z.object({}).optional())
    .handler(async ({ context }) => {
      const owner = shopOwner(context);
      const walkIn = await ensurePosWalkInCustomer(owner, owner.id);
      return {
        today: new Date().toISOString(),
        paymentAccounts: await posPaymentAccounts(db, owner.id, "shop"),
        shop: {
          id: owner.id,
          name: context.session.user.shopName || context.session.user.name,
          ownerName:
            context.session.user.ownerName || context.session.user.name,
          address: context.session.user.shopAddress || null,
          phone: context.session.user.phoneNumber || null,
        },
        defaultCustomer: {
          id: walkIn.id,
          name: walkIn.name,
          phone: walkIn.phone,
          isDefault: true,
        },
        paymentMethods: ["cash", "bank", "online"] as const,
      };
    }),

  getCatalog: shopPermissionProcedure("shop_pos", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/catalog",
      tags: ["Retailer POS"],
      summary: "Get shop-owned POS stock and progressive filters",
    })
    .input(catalogFilterSchema.optional())
    .handler(async ({ context, input }) => {
      return ownerPosCatalogResponse(shopOwner(context), input ?? {});
    }),

  searchCustomers: shopPermissionProcedure("shop_customers", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/customers",
      tags: ["Retailer POS"],
      summary: "Search the shop customer book",
    })
    .input(
      z.object({ search: z.string().trim().max(100).optional() }).optional(),
    )
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      const term = input?.search?.toLocaleLowerCase();
      const localCustomers = await db.query.warehousePosCustomer.findMany({
        where: eq(posCustomer.shopId, shopId),
        orderBy: [desc(posCustomer.isDefault), desc(posCustomer.createdAt)],
      });
      const onlineCustomers = await db
        .select({
          linkedUserId: order.userId,
          name: order.shippingName,
          phone: order.shippingPhone,
          address: order.shippingAddress,
          lastOrderAt: sql<Date>`max(${order.createdAt})`,
        })
        .from(order)
        .where(and(eq(order.shopId, shopId), eq(order.orderType, "b2c")))
        .groupBy(
          order.userId,
          order.shippingName,
          order.shippingPhone,
          order.shippingAddress,
        );

      const byPhone = new Map<
        string,
        {
          key: string;
          id: number | null;
          linkedUserId: string | null;
          name: string;
          phone: string | null;
          address: string | null;
          isDefault: boolean;
          source: "pos" | "online" | "both";
        }
      >();
      for (const customer of localCustomers) {
        const key = customer.normalizedPhone || `pos:${customer.id}`;
        byPhone.set(key, {
          key: `pos:${customer.id}`,
          id: customer.id,
          linkedUserId: customer.linkedUserId,
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
          isDefault: customer.isDefault,
          source: "pos",
        });
      }
      for (const customer of onlineCustomers) {
        const normalized =
          normalizePosPhone(customer.phone) ||
          `consumer:${customer.linkedUserId}`;
        const existing = byPhone.get(normalized);
        if (existing) {
          existing.linkedUserId ||= customer.linkedUserId;
          existing.source = "both";
        } else {
          byPhone.set(normalized, {
            key: `consumer:${customer.linkedUserId}`,
            id: null,
            linkedUserId: customer.linkedUserId,
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            isDefault: false,
            source: "online",
          });
        }
      }
      const customers = [...byPhone.values()].filter(
        (customer) =>
          !term ||
          [customer.name, customer.phone, customer.address].some((value) =>
            value?.toLocaleLowerCase().includes(term),
          ),
      );

      return { customers: customers.slice(0, 100) };
    }),

  createCustomer: shopPermissionProcedure("shop_customers", "create")
    .route({
      method: "POST",
      path: "/retailer-pos/customers",
      tags: ["Retailer POS"],
      summary: "Create or reuse a shop POS Customer",
    })
    .input(
      z.object({
        name: z.string().trim().min(2).max(150),
        phone: z.string().trim().min(7).max(30),
        address: z.string().trim().max(500).optional(),
        linkedUserId: z.string().optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      if (input.linkedUserId) {
        const relationship = await db.query.order.findFirst({
          where: and(
            eq(order.shopId, shopTenantId(context.session.user)),
            eq(order.userId, input.linkedUserId),
            eq(order.orderType, "b2c"),
          ),
          columns: { id: true },
        });
        if (!relationship) {
          throw new ORPCError("NOT_FOUND", {
            message: "Consumer has no order relationship with this shop",
          });
        }
      }
      return {
        customer: await findOrCreatePosCustomer({
          owner: shopOwner(context),
          actorId: context.session.user.id,
          ...input,
        }),
      };
    }),

  getCustomerDetail: shopPermissionProcedure("shop_customers", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/customers/{customerKey}",
      tags: ["Retailer POS"],
      summary: "Get a shop-scoped unified customer history",
    })
    .input(z.object({ customerKey: z.string().trim().min(3).max(160) }))
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      const [kind, rawId] = input.customerKey.split(":", 2);
      let customer: {
        key: string;
        id: number | null;
        linkedUserId: string | null;
        name: string;
        phone: string | null;
        address: string | null;
        isDefault: boolean;
        source: "pos" | "online" | "both";
      };

      if (kind === "pos") {
        const customerId = Number(rawId);
        if (!Number.isInteger(customerId) || customerId <= 0) {
          throw new ORPCError("BAD_REQUEST", {
            message: "Invalid POS Customer",
          });
        }
        const owned = await getOwnedPosCustomer(shopId, customerId);
        let linkedUserId = owned.linkedUserId;
        if (!linkedUserId && owned.phone) {
          const relatedConsumers = await db
            .select({ userId: order.userId, phone: order.shippingPhone })
            .from(order)
            .where(and(eq(order.shopId, shopId), eq(order.orderType, "b2c")));
          linkedUserId =
            relatedConsumers.find(
              (candidate) =>
                normalizePosPhone(candidate.phone) ===
                normalizePosPhone(owned.phone),
            )?.userId ?? null;
        }
        customer = {
          key: input.customerKey,
          id: owned.id,
          linkedUserId,
          name: owned.name,
          phone: owned.phone,
          address: owned.address,
          isDefault: owned.isDefault,
          source: linkedUserId ? "both" : "pos",
        };
      } else if (kind === "consumer" && rawId) {
        const relatedOrder = await db.query.order.findFirst({
          where: and(
            eq(order.shopId, shopId),
            eq(order.orderType, "b2c"),
            eq(order.userId, rawId),
          ),
          orderBy: [desc(order.createdAt)],
        });
        if (!relatedOrder) {
          throw new ORPCError("NOT_FOUND", { message: "Customer not found" });
        }
        customer = {
          key: input.customerKey,
          id: null,
          linkedUserId: rawId,
          name: relatedOrder.shippingName,
          phone: relatedOrder.shippingPhone,
          address: relatedOrder.shippingAddress,
          isDefault: false,
          source: "online",
        };
      } else {
        throw new ORPCError("BAD_REQUEST", {
          message: "Invalid customer reference",
        });
      }

      const posConditions: SQL[] = [eq(posSale.shopId, shopId)];
      if (customer.id) {
        posConditions.push(eq(posSale.customerId, customer.id));
      } else if (customer.linkedUserId) {
        const linkedCustomers = await db.query.warehousePosCustomer.findMany({
          where: and(
            eq(posCustomer.shopId, shopId),
            eq(posCustomer.linkedUserId, customer.linkedUserId),
          ),
          columns: { id: true },
        });
        const linkedIds = linkedCustomers.map((row) => row.id);
        if (linkedIds.length === 0) {
          posConditions.push(sql`false`);
        } else {
          posConditions.push(inArray(posSale.customerId, linkedIds));
        }
      }
      const posSales = await db.query.warehousePosSale.findMany({
        where: and(...posConditions),
        orderBy: [desc(posSale.createdAt)],
        limit: 50,
      });

      const onlineSales = customer.linkedUserId
        ? await db
            .select({
              invoiceNo: invoice.invoiceNumber,
              orderNumber: order.orderNumber,
              total: invoice.grandTotal,
              paymentStatus: invoice.paymentStatus,
              createdAt: invoice.createdAt,
            })
            .from(invoice)
            .innerJoin(order, eq(invoice.orderId, order.id))
            .where(
              and(
                eq(order.shopId, shopId),
                eq(order.userId, customer.linkedUserId),
                eq(order.orderType, "b2c"),
                eq(order.status, "delivered"),
              ),
            )
            .orderBy(desc(invoice.createdAt))
            .limit(50)
        : [];

      const payments = customer.id
        ? await db
            .select({
              id: posPayment.id,
              saleId: posPayment.saleId,
              entryType: posPayment.entryType,
              paymentMethod: posPayment.paymentMethod,
              amount: posPayment.amount,
              transactionRef: posPayment.transactionRef,
              paidAt: posPayment.paidAt,
            })
            .from(posPayment)
            .innerJoin(posSale, eq(posPayment.saleId, posSale.id))
            .where(
              and(
                eq(posSale.shopId, shopId),
                eq(posSale.customerId, customer.id),
              ),
            )
            .orderBy(desc(posPayment.paidAt))
            .limit(50)
        : [];

      return {
        customer,
        posSales,
        onlineSales,
        payments,
        summary: {
          counterPurchases: posSales.length,
          onlinePurchases: onlineSales.length,
          lifetimeValue: money(
            posSales
              .filter((sale) => sale.status !== "cancelled")
              .reduce((sum, sale) => sum + numeric(sale.total), 0) +
              onlineSales.reduce((sum, sale) => sum + numeric(sale.total), 0),
          ),
          outstanding: money(
            posSales
              .filter((sale) => sale.status !== "cancelled")
              .reduce((sum, sale) => sum + numeric(sale.due), 0),
          ),
        },
      };
    }),

  listHeldCarts: shopPermissionProcedure("shop_pos", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/held-carts",
      tags: ["Retailer POS"],
    })
    .input(z.object({}).optional())
    .handler(async ({ context }) => ({
      carts: await db.query.warehousePosCart.findMany({
        where: and(
          eq(posCart.shopId, shopTenantId(context.session.user)),
          eq(posCart.status, "held"),
        ),
        with: { customer: true },
        orderBy: [desc(posCart.createdAt)],
        limit: 40,
      }),
    })),

  // The POS has no manual discount or VAT (client 2026-12-20): the discount is
  // the best automatic offer, VAT is 0. This shows it before checkout.
  previewSale: shopPermissionProcedure("shop_pos", "view")
    .route({
      method: "POST",
      path: "/retailer-pos/preview",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        customerId: z.number().int().positive().optional(),
        deliveryCharge: deliveryChargeSchema,
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = shopOwner(context);
      const lines = await resolveOwnerPosSaleLines(owner, input.items);
      const offer = await evaluateRetailerOffer({
        shopId: owner.id,
        lines,
        customerKey: input.customerId ? `pos:${input.customerId}` : null,
      });
      const totals = calculateRetailerCheckout({
        lines,
        discount: offer
          ? { mode: "fixed", value: offer.discountAmount }
          : undefined,
        deliveryCharge: input.deliveryCharge,
      });
      return {
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        deliveryCharge: totals.deliveryCharge,
        total: totals.total,
        offer: offer ? { name: offer.name, code: offer.code } : null,
        // What the products say delivery costs; the seller can type over it
        // (client 2026-12-21, item 15).
        productDelivery: await getProductDeliveryCost(lines),
      };
    }),

  holdCart: shopPermissionProcedure("shop_pos", "create")
    .route({
      method: "POST",
      path: "/retailer-pos/held-carts",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        customerId: z.number().int().positive().optional(),
        discount: adjustmentSchema.optional(),
        tax: adjustmentSchema.optional(),
        deliveryCharge: deliveryChargeSchema,
        note: z.string().trim().max(500).optional(),
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = shopOwner(context);
      if (input.customerId)
        await getOwnedPosCustomer(owner.id, input.customerId);
      const lines = await resolveOwnerPosSaleLines(owner, input.items);
      assertExpectedPrices(input.items, lines);
      // No manual discount or VAT; the offer is applied at checkout.
      const totals = calculateRetailerCheckout({
        lines,
        deliveryCharge: input.deliveryCharge,
      });
      const [cart] = await db
        .insert(posCart)
        .values({
          ...ownerColumns(owner),
          customerId: input.customerId ?? null,
          heldRef: createHeldCartReference(),
          cartData: {
            saleType: "retail",
            items: lines.map((line) => ({
              ...line,
              quantity: money(line.quantity),
              unitPrice: money(line.unitPrice),
              lineTotal: money(line.lineTotal),
            })),
            discount: adjustmentOrDefault(undefined),
            tax: adjustmentOrDefault(undefined),
            deliveryCharge: totals.deliveryCharge,
            note: input.note || null,
          },
          subtotal: money(totals.subtotal),
          discount: money(totals.discount),
          tax: money(totals.tax),
          total: money(totals.total),
          heldById: owner.id,
        })
        .returning();
      return { cart };
    }),

  cancelHeldCart: shopPermissionProcedure("shop_pos", "delete")
    .route({
      method: "DELETE",
      path: "/retailer-pos/held-carts/{cartId}",
      tags: ["Retailer POS"],
    })
    .input(z.object({ cartId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const owner = shopOwner(context);
      const [cart] = await db
        .update(posCart)
        .set({ status: "cancelled" })
        .where(
          and(
            eq(posCart.id, input.cartId),
            posCartOwnerCondition(owner),
            eq(posCart.status, "held"),
          ),
        )
        .returning({ id: posCart.id, status: posCart.status });
      if (!cart)
        throw new ORPCError("NOT_FOUND", { message: "Held Cart not found" });
      return { cart };
    }),

  completeSale: shopPermissionProcedure("shop_pos", "create")
    .route({
      method: "POST",
      path: "/retailer-pos/sales",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        checkoutRequestId: z.string().trim().min(8).max(80),
        customerId: z.number().int().positive().optional(),
        /** Which bank or mobile account the money went into. */
        paymentAccountId: z.number().int().positive().optional(),
        paymentMethod: paymentMethodSchema,
        tenderedAmount: z.number().nonnegative(),
        transactionRef: z.string().trim().max(100).optional(),
        discount: adjustmentSchema.optional(),
        tax: adjustmentSchema.optional(),
        deliveryCharge: deliveryChargeSchema,
        note: z.string().trim().max(500).optional(),
        heldCartId: z.number().int().positive().optional(),
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = shopOwner(context);
      const duplicate = await db.query.warehousePosSale.findFirst({
        where: and(
          saleOwnerCondition(owner.id),
          eq(posSale.checkoutRequestId, input.checkoutRequestId),
        ),
      });
      if (duplicate)
        return {
          saleId: duplicate.id,
          invoiceNo: duplicate.invoiceNo,
          duplicate: true,
        };

      const customer = input.customerId
        ? await getOwnedPosCustomer(owner.id, input.customerId)
        : await ensurePosWalkInCustomer(owner, owner.id);
      if (input.heldCartId) {
        const heldCart = await db.query.warehousePosCart.findFirst({
          where: and(
            eq(posCart.id, input.heldCartId),
            eq(posCart.shopId, owner.id),
            eq(posCart.status, "held"),
          ),
          columns: { id: true },
        });
        if (!heldCart) {
          throw new ORPCError("NOT_FOUND", {
            message: "Held Cart not found or already completed",
          });
        }
      }
      const lines = await resolveOwnerPosSaleLines(owner, input.items);
      assertExpectedPrices(input.items, lines);
      // No manual discount or VAT (client 2026-12-20): the discount is the
      // best automatic offer and VAT is 0. Older clients' values are ignored.
      const appliedOffer = await evaluateRetailerOffer({
        shopId: owner.id,
        lines,
        customerKey: `pos:${customer.id}`,
      });
      const checkoutDiscount = appliedOffer
        ? { mode: "fixed" as const, value: appliedOffer.discountAmount }
        : undefined;
      const offerTotals = calculateRetailerCheckout({
        lines,
        discount: checkoutDiscount,
        deliveryCharge: input.deliveryCharge,
      });
      const effectiveTenderedAmount =
        appliedOffer && input.paymentMethod !== "cash"
          ? Math.min(input.tenderedAmount, offerTotals.total)
          : input.tenderedAmount;
      const totals = calculateRetailerCheckout({
        lines,
        discount: checkoutDiscount,
        tenderedAmount: effectiveTenderedAmount,
        deliveryCharge: input.deliveryCharge,
      });
      // No due in POS (client 2026-12-20): the sale is paid in full.
      if (totals.due > 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: `POS sales are paid in full. ${totals.due.toFixed(2)} BDT is still unpaid.`,
        });
      }
      if (input.paymentMethod !== "cash" && totals.change > 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Non-cash payment cannot exceed the sale total",
        });
      }

      const invoiceNo = await nextRetailerReceiptNumber();
      const result = await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.checkoutRequestId}))`,
        );
        const concurrentDuplicate = await tx.query.warehousePosSale.findFirst({
          where: and(
            eq(posSale.shopId, owner.id),
            eq(posSale.checkoutRequestId, input.checkoutRequestId),
          ),
        });
        if (concurrentDuplicate) {
          return { sale: concurrentDuplicate, duplicate: true };
        }
        for (const line of lines) {
          const updated = await tx
            .update(inventory)
            .set({
              availableQty: sql`CAST(${inventory.availableQty} AS numeric) - ${line.quantity}`,
            })
            .where(
              and(
                eq(inventory.ownerType, "shop"),
                eq(inventory.ownerId, owner.id),
                eq(inventory.variantId, line.variantId),
                sql`CAST(${inventory.availableQty} AS numeric) >= ${line.quantity}`,
              ),
            )
            .returning({ id: inventory.id });
          if (updated.length === 0) {
            throw new ORPCError("CONFLICT", {
              message: `Stock changed before checkout for ${line.productName}. Refresh the cart.`,
            });
          }
        }

        const discount = adjustmentOrDefault(checkoutDiscount);
        const tax = adjustmentOrDefault(undefined);
        const [created] = await tx
          .insert(posSale)
          .values({
            ...ownerColumns(owner),
            saleType: "retail",
            invoiceNo,
            checkoutRequestId: input.checkoutRequestId,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            customerAddress: customer.address,
            subtotal: money(totals.subtotal),
            discount: money(totals.discount),
            discountMode: discount.mode,
            discountValue: money(discount.value),
            tax: money(totals.tax),
            taxMode: tax.mode,
            taxValue: money(tax.value),
            deliveryCharge: money(totals.deliveryCharge),
            deliveryMethod:
              totals.deliveryCharge > 0 ? "Home Delivery" : "Self Pickup",
            total: money(totals.total),
            paid: money(totals.paid),
            due: money(totals.due),
            tenderedAmount: money(effectiveTenderedAmount),
            changeAmount: money(totals.change),
            paymentMethod: totals.paid === 0 ? "due" : input.paymentMethod,
            note: input.note || null,
            heldCartId: input.heldCartId ?? null,
            soldById: owner.id,
          })
          .returning();
        if (!created)
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Sale was not created",
          });

        const savedItems = await tx.insert(posSaleItem).values(
          lines.map((line) => ({
            saleId: created.id,
            variantId: line.variantId,
            productId: line.productId,
            sku: line.sku,
            productName: line.productName,
            variantLabel: line.variantLabel,
            quantity: money(line.quantity),
            unitLabel: line.unitLabel,
            unitPrice: money(line.unitPrice),
            lineTotal: money(line.lineTotal),
            saleMode: line.saleMode,
          })),
        ).returning({
          id: posSaleItem.id,
          variantId: posSaleItem.variantId,
          saleMode: posSaleItem.saleMode,
          quantity: posSaleItem.quantity,
        });
        // Exchange: the customer's empty cylinder joins the shop's empty stock.
        for (const item of savedItems) {
          if (item.saleMode !== "exchange") continue;
          await creditPosExchangeEmptyPack(tx, {
            ownerType: "shop",
            ownerId: owner.id,
            saleItemId: item.id,
            variantId: item.variantId,
            quantity: Number(item.quantity),
            actorId: owner.id,
          });
        }
        if (appliedOffer) {
          await tx.insert(retailerOfferApplication).values({
            retailerOfferId: appliedOffer.offerId,
            shopId: owner.id,
            posSaleId: created.id,
            customerKey: `pos:${customer.id}`,
            discountAmount: money(appliedOffer.discountAmount),
            salesAmount: money(appliedOffer.salesAmount),
          });
        }
        if (totals.paid > 0) {
          // Cash goes to Cash on Hand; bank and online money to the bank or
          // mobile account that was picked (client's Finance.pdf part 6).
          const account = await resolveMoneyAccount(tx, {
            incoming: true,
            method: input.paymentMethod,
            ownerId: owner.id,
            ownerType: "shop",
            paymentAccountId: input.paymentAccountId,
          }).catch((error: Error) => {
            throw new ORPCError("BAD_REQUEST", { message: error.message });
          });
          await tx.insert(posPayment).values({
            saleId: created.id,
            entryType: "payment",
            idempotencyKey: `checkout:${input.checkoutRequestId}`,
            paymentAccountId: account.id,
            paymentMethod: input.paymentMethod,
            amount: money(totals.paid),
            tenderedAmount: money(effectiveTenderedAmount),
            transactionRef: input.transactionRef || null,
            createdById: owner.id,
          });
          await postRetailerPosSaleAccounting(tx, {
            actorId: owner.id,
            invoiceNo: created.invoiceNo,
            ownerId: owner.id,
            paymentAccountId: account.id,
            saleDate: dhakaDateString(),
            saleId: created.id,
            total: totals.paid,
          });
        }
        if (input.heldCartId) {
          await tx
            .update(posCart)
            .set({ status: "converted" })
            .where(
              and(
                eq(posCart.id, input.heldCartId),
                eq(posCart.shopId, owner.id),
                eq(posCart.status, "held"),
              ),
            );
        }
        return { sale: created, duplicate: false };
      });

      return {
        saleId: result.sale.id,
        invoiceNo: result.sale.invoiceNo,
        duplicate: result.duplicate,
        totals,
        appliedOffer,
      };
    }),

  getSale: shopPermissionProcedure("shop_sales", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/sales/{saleId}",
      tags: ["Retailer POS"],
    })
    .input(z.object({ saleId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const sale = await db.query.warehousePosSale.findFirst({
        where: and(
          eq(posSale.id, input.saleId),
          saleOwnerCondition(shopTenantId(context.session.user)),
        ),
        with: {
          items: {
            orderBy: [posSaleItem.id],
            // The product's ID, shown under its name on a phone (client
            // mobile document 2026-12-18).
            with: {
              product: {
                columns: { id: true },
                with: { coreProduct: { columns: { catalogCode: true } } },
              },
            },
          },
          payments: { orderBy: [posPayment.paidAt] },
          soldBy: { columns: { id: true, name: true } },
          voidedBy: { columns: { id: true, name: true } },
          customer: {
            columns: {
              id: true,
              isDefault: true,
              linkedUserId: true,
              address: true,
            },
          },
        },
      });
      if (!sale)
        throw new ORPCError("NOT_FOUND", { message: "POS Sale not found" });
      const methodLabel =
        sale.paymentMethod === "online"
          ? "Online Payment"
          : sale.paymentMethod.charAt(0).toUpperCase() +
            sale.paymentMethod.slice(1);
      return {
        // The Info block of the client's Sales View (2026-12-21).
        info: {
          customerCode: await saleCustomerCode({ posCustomer: sale.customer }),
          location: saleLocation([
            sale.customerAddress ?? sale.customer?.address,
          ]),
          reference:
            sale.payments.find((payment) => payment.transactionRef)
              ?.transactionRef ?? null,
          payment: salePaymentLabel(
            Number(sale.total) || 0,
            Number(sale.paid) || 0,
            methodLabel,
          ),
        },
        sale: {
          ...sale,
          items: sale.items.map(({ product, ...item }) => ({
            ...item,
            productCode: product?.coreProduct?.catalogCode ?? null,
          })),
        },
        shop: {
          name: context.session.user.shopName || context.session.user.name,
          ownerName:
            context.session.user.ownerName || context.session.user.name,
          address: context.session.user.shopAddress || null,
          phone: context.session.user.phoneNumber || null,
        },
      };
    }),

  // The Sales View: the wholesaler's detail, for the shop's own POS sales and
  // delivered online orders (user 2026-12-23).
  getSaleDetail: shopPermissionProcedure("shop_sales", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/sales/{kind}/{id}",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        kind: z.enum(["pos", "invoice"]),
        id: z.number().int().positive(),
      }),
    )
    .handler(({ context, input }) =>
      getSaleDetail(
        { kind: "shop", id: shopTenantId(context.session.user) },
        input,
      ),
    ),

  listSales: shopPermissionProcedure("shop_sales", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/sales",
      tags: ["Retailer POS"],
    })
    .input(
      z
        .object({
          search: z.string().trim().max(100).optional(),
          source: z.enum(["all", "pos", "online"]).default("all"),
          status: z
            .enum(["all", "completed", "due", "cancelled"])
            .default("all"),
          payment: z
            .enum(["all", "cash", "bank", "online", "due"])
            .default("all"),
          dateFrom: z.string().optional(),
          dateTo: z.string().optional(),
          page: z.number().int().positive().default(1),
          limit: z.number().int().min(1).max(100).default(20),
        })
        .optional(),
    )
    .handler(async ({ context, input }) => {
      const filter = input ?? {
        source: "all" as const,
        status: "all" as const,
        payment: "all" as const,
        page: 1,
        limit: 20,
      };
      const shopId = shopTenantId(context.session.user);
      const start = parseDate(filter.dateFrom);
      const end = parseDate(filter.dateTo, true);
      const posConditions: SQL[] = [eq(posSale.shopId, shopId)];
      if (start) posConditions.push(gte(posSale.createdAt, start));
      if (end) posConditions.push(lte(posSale.createdAt, end));
      const posRows =
        filter.source === "online"
          ? []
          : await db.query.warehousePosSale.findMany({
              where: and(...posConditions),
              orderBy: [desc(posSale.createdAt)],
              with: { items: { columns: { id: true } } },
            });

      const onlineConditions: SQL[] = [
        eq(order.shopId, shopId),
        eq(order.orderType, "b2c"),
        eq(order.status, "delivered"),
      ];
      if (start) onlineConditions.push(gte(invoice.createdAt, start));
      if (end) onlineConditions.push(lte(invoice.createdAt, end));
      const onlineRows =
        filter.source === "pos"
          ? []
          : await db
              .select({
                id: invoice.id,
                orderId: invoice.orderId,
                invoiceNo: invoice.invoiceNumber,
                createdAt: invoice.createdAt,
                customerName: order.shippingName,
                customerPhone: order.shippingPhone,
                total: invoice.grandTotal,
                paymentMethod: order.paymentMethod,
                orderNumber: order.orderNumber,
              })
              .from(invoice)
              .innerJoin(order, eq(invoice.orderId, order.id))
              .where(and(...onlineConditions));
      const onlineIds = onlineRows.map((row) => row.id);
      const onlineBalances = await invoiceBalances(
        onlineRows.map((row) => row.orderId),
      );
      const onlineItems =
        onlineIds.length === 0
          ? []
          : await db
              .select({ invoiceId: invoiceItem.invoiceId, items: count() })
              .from(invoiceItem)
              .where(inArray(invoiceItem.invoiceId, onlineIds))
              .groupBy(invoiceItem.invoiceId);
      const onlineItemCount = new Map(
        onlineItems.map((row) => [row.invoiceId, Number(row.items)]),
      );

      const rows = [
        ...posRows.map((sale) => ({
          key: `pos:${sale.id}`,
          kind: "pos" as const,
          id: sale.id,
          invoiceNo: sale.invoiceNo,
          date: sale.createdAt,
          customerName: sale.customerName,
          customerPhone: sale.customerPhone,
          itemCount: sale.items.length,
          total: numeric(sale.total),
          paid: numeric(sale.paid),
          due: sale.status === "cancelled" ? 0 : numeric(sale.due),
          paymentMethod: sale.paymentMethod,
          paymentLabel: paymentLabel(sale.paymentMethod),
          status:
            sale.status === "cancelled"
              ? "cancelled"
              : numeric(sale.due) > 0
                ? "due"
                : "completed",
          source: "pos" as const,
          sourceLabel: "Counter Sale",
          sourceRef: null,
        })),
        ...onlineRows.map((row) => {
          const total = numeric(row.total);
          const balance = onlineBalances.get(row.id);
          const paid = balance?.paid ?? 0;
          const due = balance?.due ?? 0;
          return {
            key: `online:${row.id}`,
            kind: "online" as const,
            id: row.id,
            invoiceNo: row.invoiceNo,
            date: row.createdAt,
            customerName: row.customerName,
            customerPhone: row.customerPhone,
            itemCount: onlineItemCount.get(row.id) ?? 0,
            total,
            paid,
            due,
            paymentMethod: row.paymentMethod,
            paymentLabel: paymentLabel(row.paymentMethod),
            status: due > 0 ? "due" : "completed",
            source: "online" as const,
            sourceLabel: "Online Order",
            sourceRef: row.orderNumber,
          };
        }),
      ]
        .filter((row) => {
          if (filter.status !== "all" && row.status !== filter.status)
            return false;
          if (filter.payment !== "all") {
            if (filter.payment === "due" && row.due <= 0) return false;
            if (
              filter.payment !== "due" &&
              row.paymentMethod !== filter.payment &&
              !(
                filter.payment === "bank" &&
                row.paymentMethod === "bank_transfer"
              ) &&
              !(
                filter.payment === "online" &&
                ONLINE_METHODS.has(row.paymentMethod ?? "")
              )
            )
              return false;
          }
          const term = filter.search?.toLocaleLowerCase();
          return (
            !term ||
            [
              row.invoiceNo,
              row.customerName,
              row.customerPhone,
              row.sourceRef,
            ].some((value) => value?.toLocaleLowerCase().includes(term))
          );
        })
        .sort((a, b) => b.date.getTime() - a.date.getTime());

      const page = filter.page ?? 1;
      const limit = filter.limit ?? 20;
      return {
        rows: rows.slice((page - 1) * limit, page * limit),
        // Every row of the filters, for Export Report.
        exportRows: rows,
        pagination: {
          page,
          limit,
          total: rows.length,
          pages: Math.max(1, Math.ceil(rows.length / limit)),
        },
        summary: {
          count: rows.length,
          total: money(
            rows
              .filter((row) => row.status !== "cancelled")
              .reduce((sum, row) => sum + row.total, 0),
          ),
          paid: money(rows.reduce((sum, row) => sum + row.paid, 0)),
          due: money(rows.reduce((sum, row) => sum + row.due, 0)),
        },
      };
    }),

  /** The Overview card above the Sales list (client 2026-12-23). */
  getSalesOverview: shopPermissionProcedure("shop_sales", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/sales-overview",
      tags: ["Retailer POS"],
      summary: "Sales KPIs and trend for this month or the last 12 months",
    })
    .input(z.object({ period: z.enum(["month", "year"]).default("month") }))
    .handler(({ context, input }) =>
      salesOverview(
        { kind: "shop", id: shopTenantId(context.session.user) },
        input.period,
      ),
    ),

  listReceivables: shopPermissionProcedure("shop_receivables", "view")
    .route({
      method: "GET",
      path: "/retailer-pos/receivables",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({ search: z.string().trim().max(100).optional() }).optional(),
    )
    .handler(async ({ context, input }) => {
      const term = input?.search?.trim();
      const conditions: SQL[] = [
        eq(posSale.shopId, shopTenantId(context.session.user)),
        eq(posSale.status, "completed"),
        sql`CAST(${posSale.due} AS numeric) > 0`,
      ];
      if (term) {
        const search = or(
          ilike(posSale.invoiceNo, `%${term}%`),
          ilike(posSale.customerName, `%${term}%`),
          ilike(posSale.customerPhone, `%${term}%`),
        );
        if (search) conditions.push(search);
      }
      const rows = await db
        .select({
          saleId: posSale.id,
          invoiceNo: posSale.invoiceNo,
          customerId: posSale.customerId,
          customerName: posSale.customerName,
          customerPhone: posSale.customerPhone,
          total: posSale.total,
          paid: posSale.paid,
          due: posSale.due,
          createdAt: posSale.createdAt,
        })
        .from(posSale)
        .where(and(...conditions))
        .orderBy(desc(posSale.createdAt));
      return {
        rows,
        summary: {
          customers: new Set(rows.map((row) => row.customerId)).size,
          receipts: rows.length,
          due: money(rows.reduce((sum, row) => sum + numeric(row.due), 0)),
        },
      };
    }),

  collectDue: shopPermissionProcedure("shop_receivables", "update")
    .route({
      method: "POST",
      path: "/retailer-pos/receivables/{saleId}/payments",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        saleId: z.number().int().positive(),
        idempotencyKey: z.string().trim().min(8).max(80),
        amount: z.number().positive(),
        paymentMethod: paymentMethodSchema,
        transactionRef: z.string().trim().max(100).optional(),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      const prior = await db.query.warehousePosPayment.findFirst({
        where: eq(posPayment.idempotencyKey, input.idempotencyKey),
      });
      if (prior) {
        const sale = await db.query.warehousePosSale.findFirst({
          where: and(eq(posSale.id, prior.saleId), eq(posSale.shopId, shopId)),
        });
        if (!sale)
          throw new ORPCError("NOT_FOUND", { message: "Payment not found" });
        return { paid: sale.paid, due: sale.due, duplicate: true };
      }

      return db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.saleId})`);
        const sale = await tx.query.warehousePosSale.findFirst({
          where: and(eq(posSale.id, input.saleId), eq(posSale.shopId, shopId)),
        });
        if (!sale)
          throw new ORPCError("NOT_FOUND", { message: "POS Sale not found" });
        if (sale.status !== "completed")
          throw new ORPCError("BAD_REQUEST", {
            message: "Cancelled sales cannot receive payment",
          });
        const due = numeric(sale.due);
        if (due <= 0)
          throw new ORPCError("BAD_REQUEST", {
            message: "This sale has no Outstanding Balance",
          });
        if (input.amount > due)
          throw new ORPCError("BAD_REQUEST", {
            message: `Amount exceeds the Outstanding Balance of BDT ${money(due)}`,
          });
        const nextPaid = numeric(sale.paid) + input.amount;
        const nextDue = due - input.amount;
        await tx.insert(posPayment).values({
          saleId: sale.id,
          entryType: "payment",
          idempotencyKey: input.idempotencyKey,
          paymentMethod: input.paymentMethod,
          amount: money(input.amount),
          tenderedAmount: money(input.amount),
          transactionRef: input.transactionRef || null,
          note: input.note || null,
          createdById: shopId,
        });
        await tx
          .update(posSale)
          .set({ paid: money(nextPaid), due: money(nextDue) })
          .where(eq(posSale.id, sale.id));
        return { paid: money(nextPaid), due: money(nextDue), duplicate: false };
      });
    }),

  voidSale: shopPermissionProcedure("shop_sales", "delete")
    .route({
      method: "POST",
      path: "/retailer-pos/sales/{saleId}/void",
      tags: ["Retailer POS"],
    })
    .input(
      z.object({
        saleId: z.number().int().positive(),
        reason: z.string().trim().min(5).max(500),
      }),
    )
    .handler(async ({ context, input }) => {
      const shopId = shopTenantId(context.session.user);
      return db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.saleId})`);
        const sale = await tx.query.warehousePosSale.findFirst({
          where: and(eq(posSale.id, input.saleId), eq(posSale.shopId, shopId)),
          with: { items: true, payments: true },
        });
        if (!sale)
          throw new ORPCError("NOT_FOUND", { message: "POS Sale not found" });
        if (sale.status === "cancelled")
          return { success: true, duplicate: true };
        for (const item of sale.items) {
          if (!item.variantId) continue;
          if (item.saleMode === "exchange") {
            await creditPosExchangeEmptyPack(tx, {
              ownerType: "shop",
              ownerId: shopId,
              saleItemId: item.id,
              variantId: item.variantId,
              quantity: numeric(item.quantity),
              actorId: shopId,
              void: true,
            });
          }
          await tx
            .update(inventory)
            .set({
              availableQty: sql`CAST(${inventory.availableQty} AS numeric) + ${numeric(item.quantity)}`,
            })
            .where(
              and(
                eq(inventory.ownerType, "shop"),
                eq(inventory.ownerId, shopId),
                eq(inventory.variantId, item.variantId),
              ),
            );
        }
        for (const payment of sale.payments.filter(
          (entry) => entry.entryType === "payment",
        )) {
          await tx.insert(posPayment).values({
            saleId: sale.id,
            entryType: "reversal",
            reversesPaymentId: payment.id,
            paymentAccountId: payment.paymentAccountId,
            paymentMethod: payment.paymentMethod,
            amount: payment.amount,
            transactionRef: payment.transactionRef,
            note: `Sale Void: ${input.reason}`,
            createdById: shopId,
          });
        }
        await voidRetailerPosSaleAccounting(tx, {
          ownerId: shopId,
          reason: input.reason,
          saleId: sale.id,
        });
        await tx
          .update(posSale)
          .set({
            status: "cancelled",
            due: "0.00",
            voidReason: input.reason,
            voidedById: shopId,
            voidedAt: new Date(),
          })
          .where(eq(posSale.id, sale.id));
        await tx
          .delete(retailerOfferApplication)
          .where(eq(retailerOfferApplication.posSaleId, sale.id));
        return { success: true, duplicate: false };
      });
    }),
};
