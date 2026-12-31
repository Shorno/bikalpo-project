import { order, retailerOfferApplication } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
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
  note?: string;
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
 * The retailer accepts a consumer's order as placed, or rejects it. Quantities
 * and charges stay as the consumer ordered. An accepted order waits for its
 * one invoice.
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

  await tx
    .update(order)
    .set({
      status: "ready_for_dispatch",
      confirmedSubtotal: existing.subtotal,
      confirmedTotal: existing.total,
      confirmedAt: now,
      readyAt: existing.readyAt ?? now,
      adminNote,
    })
    .where(eq(order.id, existing.id));

  return {
    success: true,
    modified: false,
    message: `Order ${existing.orderNumber} accepted`,
  };
}
