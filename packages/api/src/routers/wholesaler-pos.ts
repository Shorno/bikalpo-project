import { db } from "@bikalpo-project/db";
import {
  financePaymentAccount,
  inventory,
  warehousePosCart as posCart,
  warehousePosCustomer as posCustomer,
  warehousePosPayment as posPayment,
  warehousePosSale as posSale,
  warehousePosSaleItem as posSaleItem,
  retailerOfferApplication,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { warehouseProcedure } from "../index";
import type { PosOwner } from "../services/owner-pos";
import {
  createHeldCartReference,
  ensurePosWalkInCustomer,
  findOrCreatePosCustomer,
  ownerColumns,
  ownerPosCatalogResponse,
  posCartOwnerCondition,
  resolveOwnerPosSaleLines,
} from "../services/owner-pos-store";
import {
  ensurePosPaymentAccount,
  POS_PAYMENT_ACCOUNTS,
} from "../services/owner-finance-accounts";
import { getProductDeliveryCost } from "../services/product-delivery-cost";
import { evaluateRetailerOffer } from "../services/retailer-offer-engine";
import { postWarehousePosSaleAccounting } from "../services/warehouse-pos-accounting";
import { dhakaDateString } from "../utils/date";
import { creditPosExchangeEmptyPack } from "./helpers/empty-pack-stock";
import {
  assertExpectedPrices,
  calculateRetailerCheckout,
  cartItemSchema,
  catalogFilterSchema,
  deliveryChargeSchema,
} from "./retailer-pos";
import { generateInvoiceNo } from "./warehouse-pos";

/**
 * The wholesaler POS on the same rules and screen as the retailer POS
 * (client 2026-12-20, item 20): automatic offers, no manual discount or VAT,
 * paid in full, Delivery switch, New / Exchange cards. Unlike the retailer,
 * the money goes into one of the wholesaler's Finance accounts (Cash, Online
 * Payment = mobile banking, Bank) and is posted to the books.
 * The older `warehousePos` endpoints stay for Quick Purchase and the invoice.
 */

type WarehouseContext = {
  session: { user: { id: string; name: string; phoneNumber?: string | null } };
};

function warehouseOwner(context: WarehouseContext): PosOwner {
  return { kind: "warehouse", id: context.session.user.id };
}

function money(value: number | string | null | undefined) {
  const parsed = Number(value ?? 0);
  return (Number.isFinite(parsed) ? parsed : 0).toFixed(2);
}

async function getOwnedPosCustomer(warehouseId: string, customerId: number) {
  const customer = await db.query.warehousePosCustomer.findFirst({
    where: and(
      eq(posCustomer.id, customerId),
      eq(posCustomer.warehouseId, warehouseId),
    ),
  });
  if (!customer) {
    throw new ORPCError("NOT_FOUND", { message: "POS Customer not found" });
  }
  return customer;
}

export const wholesalerPosRouter = {
  getBootstrap: warehouseProcedure
    .input(z.object({}).optional())
    .handler(async ({ context }) => {
      const owner = warehouseOwner(context);
      const walkIn = await ensurePosWalkInCustomer(owner, owner.id);
      // Where Cash / Bank / Online money goes: Cash on Hand, Bank Account and
      // Online Banking come first, so the screen picks them unless the
      // wholesaler chooses another account of that kind (client 2026-12-21).
      await Promise.all(
        (["cash", "bank", "online"] as const).map((method) =>
          ensurePosPaymentAccount(db, {
            method,
            ownerId: owner.id,
            ownerType: "warehouse",
          }),
        ),
      );
      const posAccountCodes = new Set<string>(
        Object.values(POS_PAYMENT_ACCOUNTS).map((account) => account.code),
      );
      const accounts = await db.query.financePaymentAccount.findMany({
        where: and(
          eq(financePaymentAccount.ownerId, owner.id),
          eq(financePaymentAccount.ownerType, "warehouse"),
          eq(financePaymentAccount.isActive, true),
        ),
        orderBy: [
          desc(financePaymentAccount.isDefault),
          financePaymentAccount.name,
        ],
      });
      return {
        today: new Date().toISOString(),
        paymentAccounts: [
          ...accounts.filter((account) => posAccountCodes.has(account.code)),
          ...accounts.filter((account) => !posAccountCodes.has(account.code)),
        ].map((account) => ({
          id: account.id,
          name: account.name,
          isDefault: account.isDefault,
          method:
            account.type === "cash"
              ? ("cash" as const)
              : account.type === "bank"
                ? ("bank" as const)
                : ("online" as const),
        })),
        shop: {
          id: owner.id,
          name: context.session.user.name,
          ownerName: context.session.user.name,
          address: null,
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

  getCatalog: warehouseProcedure
    .input(catalogFilterSchema.optional())
    .handler(async ({ context, input }) =>
      ownerPosCatalogResponse(warehouseOwner(context), input ?? {}),
    ),

  searchCustomers: warehouseProcedure
    .input(
      z.object({ search: z.string().trim().max(100).optional() }).optional(),
    )
    .handler(async ({ context, input }) => {
      const term = input?.search?.toLocaleLowerCase();
      const rows = await db.query.warehousePosCustomer.findMany({
        where: eq(posCustomer.warehouseId, context.session.user.id),
        orderBy: [desc(posCustomer.isDefault), desc(posCustomer.createdAt)],
      });
      const customers = rows
        .map((customer) => ({
          key: `pos:${customer.id}`,
          id: customer.id as number | null,
          linkedUserId: customer.linkedUserId,
          name: customer.name,
          phone: customer.phone,
          address: customer.address,
          isDefault: customer.isDefault,
          source: "pos" as "pos" | "online" | "both",
        }))
        .filter(
          (customer) =>
            !term ||
            [customer.name, customer.phone, customer.address].some((value) =>
              value?.toLocaleLowerCase().includes(term),
            ),
        );
      return { customers: customers.slice(0, 100) };
    }),

  createCustomer: warehouseProcedure
    .input(
      z.object({
        name: z.string().trim().min(2).max(150),
        phone: z.string().trim().min(7).max(30),
        address: z.string().trim().max(500).optional(),
        linkedUserId: z.string().optional(),
      }),
    )
    .handler(async ({ context, input }) => ({
      customer: await findOrCreatePosCustomer({
        owner: warehouseOwner(context),
        actorId: context.session.user.id,
        name: input.name,
        phone: input.phone,
        address: input.address,
      }),
    })),

  listHeldCarts: warehouseProcedure
    .input(z.object({}).optional())
    .handler(async ({ context }) => ({
      carts: await db.query.warehousePosCart.findMany({
        where: and(
          posCartOwnerCondition(warehouseOwner(context)),
          eq(posCart.status, "held"),
        ),
        with: { customer: true },
        orderBy: [desc(posCart.createdAt)],
        limit: 40,
      }),
    })),

  previewSale: warehouseProcedure
    .input(
      z.object({
        customerId: z.number().int().positive().optional(),
        deliveryCharge: deliveryChargeSchema,
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = warehouseOwner(context);
      const lines = await resolveOwnerPosSaleLines(owner, input.items);
      const offer = await evaluateRetailerOffer({
        shopId: owner.id,
        ownerKind: "warehouse",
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

  holdCart: warehouseProcedure
    .input(
      z.object({
        customerId: z.number().int().positive().optional(),
        deliveryCharge: deliveryChargeSchema,
        note: z.string().trim().max(500).optional(),
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = warehouseOwner(context);
      if (input.customerId) await getOwnedPosCustomer(owner.id, input.customerId);
      const lines = await resolveOwnerPosSaleLines(owner, input.items);
      assertExpectedPrices(input.items, lines);
      const totals = calculateRetailerCheckout({
        lines,
        deliveryCharge: input.deliveryCharge,
      });
      const [cart] = await db
        .insert(posCart)
        .values({
          ...ownerColumns(owner),
          customerId: input.customerId ?? null,
          heldRef: createHeldCartReference().replace("SHOP-", "WH-"),
          cartData: {
            saleType: "wholesale",
            items: lines.map((line) => ({
              ...line,
              quantity: money(line.quantity),
              unitPrice: money(line.unitPrice),
              lineTotal: money(line.lineTotal),
            })),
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

  cancelHeldCart: warehouseProcedure
    .input(z.object({ cartId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const [cart] = await db
        .update(posCart)
        .set({ status: "cancelled" })
        .where(
          and(
            eq(posCart.id, input.cartId),
            posCartOwnerCondition(warehouseOwner(context)),
            eq(posCart.status, "held"),
          ),
        )
        .returning({ id: posCart.id, status: posCart.status });
      if (!cart)
        throw new ORPCError("NOT_FOUND", { message: "Held Cart not found" });
      return { cart };
    }),

  completeSale: warehouseProcedure
    .input(
      z.object({
        checkoutRequestId: z.string().trim().min(8).max(80),
        customerId: z.number().int().positive().optional(),
        paymentMethod: z.enum(["cash", "bank", "online"]),
        paymentAccountId: z.number().int().positive(),
        tenderedAmount: z.number().nonnegative().optional(),
        transactionRef: z.string().trim().max(100).optional(),
        deliveryCharge: deliveryChargeSchema,
        note: z.string().trim().max(500).optional(),
        heldCartId: z.number().int().positive().optional(),
        items: z.array(cartItemSchema).min(1),
      }),
    )
    .handler(async ({ context, input }) => {
      const owner = warehouseOwner(context);
      const duplicate = await db.query.warehousePosSale.findFirst({
        where: and(
          eq(posSale.warehouseId, owner.id),
          eq(posSale.checkoutRequestId, input.checkoutRequestId),
        ),
      });
      if (duplicate) {
        return {
          saleId: duplicate.id,
          invoiceNo: duplicate.invoiceNo,
          duplicate: true,
        };
      }

      const account = await db.query.financePaymentAccount.findFirst({
        where: and(
          eq(financePaymentAccount.id, input.paymentAccountId),
          eq(financePaymentAccount.ownerId, owner.id),
          eq(financePaymentAccount.ownerType, "warehouse"),
          eq(financePaymentAccount.isActive, true),
        ),
      });
      if (
        !account ||
        account.type !== POS_PAYMENT_ACCOUNTS[input.paymentMethod].type
      ) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Pick an active account for this payment method",
        });
      }

      const customer = input.customerId
        ? await getOwnedPosCustomer(owner.id, input.customerId)
        : await ensurePosWalkInCustomer(owner, owner.id);
      if (input.heldCartId) {
        const heldCart = await db.query.warehousePosCart.findFirst({
          where: and(
            eq(posCart.id, input.heldCartId),
            posCartOwnerCondition(owner),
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
      const appliedOffer = await evaluateRetailerOffer({
        shopId: owner.id,
        ownerKind: "warehouse",
        lines,
        customerKey: `pos:${customer.id}`,
      });
      const checkoutDiscount = appliedOffer
        ? { mode: "fixed" as const, value: appliedOffer.discountAmount }
        : undefined;
      // Paid in full (client 2026-12-20): no due. Cash can be more than the
      // total, and the change is given back (Paid box, client 2026-12-21).
      const totals = calculateRetailerCheckout({
        lines,
        discount: checkoutDiscount,
        deliveryCharge: input.deliveryCharge,
      });
      const total = totals.total;
      const tendered =
        Math.round((input.tenderedAmount ?? total) * 100) / 100;
      const change = Math.round((tendered - total) * 100) / 100;
      if (change < 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: `POS sales are paid in full. ${(-change).toFixed(2)} BDT is still unpaid.`,
        });
      }
      if (input.paymentMethod !== "cash" && change > 0) {
        throw new ORPCError("BAD_REQUEST", {
          message: "Non-cash payment cannot exceed the sale total",
        });
      }
      const saleDate = dhakaDateString();

      const invoiceNo = await generateInvoiceNo();
      const result = await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${input.checkoutRequestId}))`,
        );
        const concurrentDuplicate = await tx.query.warehousePosSale.findFirst({
          where: and(
            eq(posSale.warehouseId, owner.id),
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
                eq(inventory.ownerType, "warehouse"),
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

        const [created] = await tx
          .insert(posSale)
          .values({
            ...ownerColumns(owner),
            saleType: "wholesale",
            invoiceNo,
            checkoutRequestId: input.checkoutRequestId,
            customerId: customer.id,
            customerName: customer.name,
            customerPhone: customer.phone,
            customerAddress: customer.address,
            subtotal: money(totals.subtotal),
            discount: money(totals.discount),
            discountMode: "fixed",
            discountValue: money(totals.discount),
            tax: "0.00",
            taxMode: "fixed",
            taxValue: "0.00",
            deliveryCharge: money(totals.deliveryCharge),
            deliveryMethod:
              totals.deliveryCharge > 0 ? "Home Delivery" : "Self Pickup",
            total: money(total),
            paid: money(total),
            due: "0.00",
            tenderedAmount: money(tendered),
            changeAmount: money(change),
            paymentMethod: input.paymentMethod,
            paymentStatus: "paid",
            responsiblePersonId: owner.id,
            responsiblePersonName: context.session.user.name,
            saleDate,
            status: "completed",
            note: input.note || null,
            heldCartId: input.heldCartId ?? null,
            soldById: owner.id,
          })
          .returning();
        if (!created) {
          throw new ORPCError("INTERNAL_SERVER_ERROR", {
            message: "Sale was not created",
          });
        }

        const savedItems = await tx
          .insert(posSaleItem)
          .values(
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
          )
          .returning({
            id: posSaleItem.id,
            variantId: posSaleItem.variantId,
            saleMode: posSaleItem.saleMode,
            quantity: posSaleItem.quantity,
          });
        for (const item of savedItems) {
          if (item.saleMode !== "exchange") continue;
          await creditPosExchangeEmptyPack(tx, {
            ownerType: "warehouse",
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
        if (total > 0) {
          await tx.insert(posPayment).values({
            saleId: created.id,
            entryType: "payment",
            idempotencyKey: `checkout:${input.checkoutRequestId}`,
            paymentAccountId: account.id,
            paymentMethod: input.paymentMethod,
            amount: money(total),
            tenderedAmount: money(tendered),
            transactionRef: input.transactionRef || null,
            createdById: owner.id,
          });
        }
        await postWarehousePosSaleAccounting(tx, {
          actorId: owner.id,
          deliveryCharge: totals.deliveryCharge,
          discount: totals.discount,
          due: 0,
          invoiceNo: created.invoiceNo,
          ownerId: owner.id,
          payments: [{ appliedAmount: total, paymentAccountId: account.id }],
          saleDate,
          saleId: created.id,
          total,
        });
        if (input.heldCartId) {
          await tx
            .update(posCart)
            .set({ status: "converted" })
            .where(
              and(
                eq(posCart.id, input.heldCartId),
                posCartOwnerCondition(owner),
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
};
