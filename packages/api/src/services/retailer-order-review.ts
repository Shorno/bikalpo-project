import {
  order,
  orderItem,
  retailerOfferApplication,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import type { OrderChargeEntries } from "../lib/order-charges";
import { buildOrderPricingSummary } from "../routers/helpers/order-pricing-summary";
import { withApprovedDelivery } from "./product-delivery-rates";
import {
  createRetailerOrderStockWriter,
  RetailerOrderStockError,
  releaseRetailerOrderStock,
} from "../routers/helpers/retailer-order-stock";

const round = (value: number) => Math.round(value * 100) / 100;

export type RetailerOrderReview = {
  shopId: string;
  orderId: number;
  decision: "accept" | "reject";
  /** Approved quantity per line; a line left out is approved in full. */
  items?: Array<{ itemId: number; approvedQty: number }>;
  note?: string;
  charges?: OrderChargeEntries;
};

type ReviewLine = {
  id: number;
  productName: string;
  quantity: number;
  unitPrice: string;
  inventoryQty: string | null;
  expectedEmptyPackQty: number;
};

/**
 * One order line once `approvedQty` of it is accepted: what to save on the
 * line, and the stock to give back. The whole quantity was reserved when the
 * consumer ordered, so approving less only releases the difference.
 */
export function approveOrderLine(item: ReviewLine, approvedQty: number) {
  if (approvedQty > item.quantity) {
    throw new ORPCError("BAD_REQUEST", {
      message: `Approved quantity cannot exceed ordered quantity for ${item.productName}`,
    });
  }
  const reserved = Number(item.inventoryQty ?? item.quantity);
  const kept = round((reserved * approvedQty) / item.quantity);
  return {
    id: item.id,
    releaseQty: round(reserved - kept),
    values: {
      modifiedQty: approvedQty === item.quantity ? null : approvedQty,
      // Stock is released or used up by this number, on cancel and handover.
      inventoryQty:
        approvedQty === item.quantity ? item.inventoryQty : kept.toFixed(2),
      totalPrice: round(approvedQty * Number(item.unitPrice)).toFixed(2),
      // The consumer brings one empty for each cylinder still coming.
      expectedEmptyPackQty: Math.min(item.expectedEmptyPackQty, approvedQty),
    },
  };
}

/**
 * The offer, coupon and reward parts of a new order discount. They shrink
 * with it, so a part never exceeds the whole; what the seller adds on top
 * stays a plain discount.
 */
export function splitDiscount(
  before: {
    discount: string;
    productDiscount: string;
    couponDiscount: string;
    rewardDiscount: string;
  },
  discount: number,
) {
  const old = Number(before.discount);
  const share = old > 0 ? Math.min(1, discount / old) : 0;
  const part = (value: string) => round(Number(value) * share).toFixed(2);
  return {
    productDiscount: part(before.productDiscount),
    couponDiscount: part(before.couponDiscount),
    rewardDiscount: part(before.rewardDiscount),
  };
}

/**
 * The retailer accepts a consumer's order, whole or with smaller quantities,
 * or rejects it, as a wholesaler reviews a retailer's order (client
 * 2026-12-23). An accepted order waits for its one invoice.
 */
export async function reviewRetailerOrder(tx: any, input: RetailerOrderReview) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.orderId})`);
  const existing = await tx.query.order.findFirst({
    where: and(
      eq(order.id, input.orderId),
      eq(order.shopId, input.shopId),
      eq(order.orderType, "b2c"),
    ),
    with: { items: true },
  });
  if (!existing) {
    throw new ORPCError("NOT_FOUND", {
      message: "Order not found or not owned by your shop",
    });
  }
  if (existing.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only pending orders can be reviewed",
    });
  }
  const release = async (
    lines: Parameters<typeof releaseRetailerOrderStock>[2],
  ) => {
    try {
      await releaseRetailerOrderStock(
        createRetailerOrderStockWriter(tx),
        input.shopId,
        lines,
      );
    } catch (error) {
      if (error instanceof RetailerOrderStockError) {
        throw new ORPCError("BAD_REQUEST", { message: error.message });
      }
      throw error;
    }
  };
  const now = new Date();
  const adminNote = input.note?.trim() || existing.adminNote;

  if (input.decision === "reject") {
    await release(existing.items);
    // The offer it used is free again, as when the consumer cancels.
    await tx
      .delete(retailerOfferApplication)
      .where(eq(retailerOfferApplication.orderId, existing.id));
    await tx
      .update(order)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancelKind: "rejected",
        dueAmount: "0.00",
        adminNote,
      })
      .where(eq(order.id, existing.id));
    return {
      success: true,
      modified: false,
      message: `Order ${existing.orderNumber} rejected`,
    };
  }

  const approvedById = new Map(
    (input.items ?? []).map((item) => [item.itemId, item.approvedQty]),
  );
  const reviewed = (existing.items as Array<typeof orderItem.$inferSelect>).map(
    (item) => ({
      item,
      line: approveOrderLine(item, approvedById.get(item.id) ?? item.quantity),
    }),
  );
  if (reviewed.every(({ line }) => line.values.modifiedQty === 0)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "At least one item quantity must be approved",
    });
  }
  const modified = reviewed.some(({ line }) => line.values.modifiedQty != null);

  // Delivery follows the approved quantities unless the retailer set it.
  const priced = input.charges
    ? existing
    : await withApprovedDelivery(
        existing,
        reviewed.map(({ item, line }) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          approvedQty: line.values.modifiedQty ?? item.quantity,
        })),
        tx,
      );
  const pricing = buildOrderPricingSummary({
    orderData: priced,
    approvedSubtotal: reviewed.reduce(
      (sum, { line }) => sum + Number(line.values.totalPrice),
      0,
    ),
    charges: input.charges,
  });
  for (const { line } of reviewed) {
    await tx
      .update(orderItem)
      .set(line.values)
      .where(eq(orderItem.id, line.id));
  }
  await release(
    reviewed
      .filter(({ line }) => line.releaseQty > 0)
      .map(({ item, line }) => ({
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productName,
        quantity: item.quantity,
        inventoryQty: line.releaseQty.toFixed(2),
      })),
  );
  await tx
    .update(order)
    .set({
      status: "ready_for_dispatch",
      subtotal: pricing.approvedSubtotal,
      discount: pricing.discountAmount,
      ...splitDiscount(existing, Number(pricing.discountAmount)),
      taxAmount: pricing.taxAmount,
      otherCharge: pricing.otherCharge,
      chargeRates: pricing.chargeRates,
      // A delivery charge the retailer set replaces checkout's fees.
      ...(input.charges
        ? {
            shippingCost: pricing.shippingCost,
            deliveryFee: pricing.shippingCost,
            shippingFee: "0.00",
          }
        : {
            shippingCost: priced.shippingCost,
            deliveryFee: priced.deliveryFee,
          }),
      total: pricing.finalTotal,
      dueAmount: Math.max(
        0,
        Number(pricing.finalTotal) - Number(existing.paidAmount),
      ).toFixed(2),
      confirmedSubtotal: pricing.approvedSubtotal,
      confirmedTotal: pricing.finalTotal,
      confirmedAt: now,
      readyAt: existing.readyAt ?? now,
      // Recorded so the order reads "(Edited)"; nobody approves it again.
      modifiedByWarehouseAt: modified ? now : null,
      modificationAcceptedAt: modified ? now : null,
      modificationRejectedAt: null,
      adminNote,
    })
    .where(eq(order.id, existing.id));

  return {
    success: true,
    modified,
    message: modified
      ? `Order ${existing.orderNumber} accepted with quantity changes`
      : `Order ${existing.orderNumber} accepted`,
  };
}
