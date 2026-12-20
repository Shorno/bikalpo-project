import { db } from "@bikalpo-project/db";
import {
  carton,
  deliveryGroup,
  deliveryGroupInvoice,
  inventory,
  invoice,
  invoiceItem,
  order,
  orderItem,
  orderReturn,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import type { FulfillmentOwner } from "../routers/helpers/fulfillment-owner";
import {
  settleOrderProgress,
  syncOrderFromDeliveredInvoice,
} from "../routers/helpers/invoice-fulfillment";
import {
  type RetailerCylinderHandoffInput,
  settleRetailerCylinderHandoff,
} from "../routers/helpers/retailer-cylinder-handoff";

/**
 * What the owner can do to an invoice himself, without a rider (client
 * 2026-12-18): complete it, or cancel it as a full return. The rider's own
 * delivery and return flow is untouched. The owner is a wholesaler (its B2B
 * invoices) or a retailer (its invoices to consumers).
 */

type InvoiceOwner = Extract<FulfillmentOwner, { kind: "warehouse" | "shop" }>;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const ENDED = new Set(["delivered", "returned"]);
const round = (value: number) => Math.round(value * 100) / 100;

async function loadOwnInvoice(tx: Tx, owner: InvoiceOwner, invoiceId: number) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${invoiceId})`);
  const row = await tx.query.invoice.findFirst({
    where: eq(invoice.id, invoiceId),
    with: { items: true, order: { with: { items: true } } },
  });
  const owns =
    owner.kind === "warehouse"
      ? row?.order?.warehouseId === owner.id && row.order.orderType === "b2b"
      : row?.order?.shopId === owner.id && row.order.orderType === "b2c";
  if (!row?.order || !owns) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }
  if (ENDED.has(row.deliveryStatus)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `${row.invoiceNumber} is already ${row.deliveryStatus}`,
    });
  }
  return row;
}

/** Closes the rider's link for this invoice, and the trip once nothing is left. */
async function closeDeliveryLink(
  tx: Tx,
  invoiceId: number,
  status: "delivered" | "returned",
) {
  const [link] = await tx
    .update(deliveryGroupInvoice)
    .set({
      status,
      ...(status === "delivered" ? { deliveredAt: new Date() } : {}),
    })
    .where(
      and(
        eq(deliveryGroupInvoice.invoiceId, invoiceId),
        eq(deliveryGroupInvoice.status, "pending"),
      ),
    )
    .returning({ groupId: deliveryGroupInvoice.groupId });
  if (!link) return;

  if (status === "delivered") {
    await tx
      .update(deliveryGroup)
      .set({ completedInvoices: sql`${deliveryGroup.completedInvoices} + 1` })
      .where(eq(deliveryGroup.id, link.groupId));
  }
  const [pending] = await tx
    .select({ count: count() })
    .from(deliveryGroupInvoice)
    .where(
      and(
        eq(deliveryGroupInvoice.groupId, link.groupId),
        eq(deliveryGroupInvoice.status, "pending"),
      ),
    );
  if ((pending?.count ?? 0) > 0) return;
  const [notDelivered] = await tx
    .select({ count: count() })
    .from(deliveryGroupInvoice)
    .where(
      and(
        eq(deliveryGroupInvoice.groupId, link.groupId),
        sql`${deliveryGroupInvoice.status} <> 'delivered'`,
      ),
    );
  await tx
    .update(deliveryGroup)
    .set({
      status: (notDelivered?.count ?? 0) > 0 ? "partial" : "completed",
      completedAt: new Date(),
    })
    .where(eq(deliveryGroup.id, link.groupId));
}

/**
 * Order Complete for an internal-delivery invoice: delivered, as the rider
 * would mark it. A self-pickup invoice still needs the customer's code.
 */
export type CompleteInvoiceInput = {
  owner: InvoiceOwner;
  invoiceId: number;
  /** Retailer only: the Exchange empties taken back at the handoff. */
  handoff?: RetailerCylinderHandoffInput;
};

export async function completeInvoiceByOwner(input: CompleteInvoiceInput) {
  return db.transaction((tx) => completeInvoiceByOwnerTx(tx, input));
}

/** The completion inside a caller's transaction. */
export async function completeInvoiceByOwnerTx(
  tx: Tx,
  input: CompleteInvoiceInput,
) {
  {
    const row = await loadOwnInvoice(tx, input.owner, input.invoiceId);
    if (row.fulfillmentMode === "self_pickup") {
      throw new ORPCError("BAD_REQUEST", {
        message: "A self pickup needs the customer's pickup code",
      });
    }
    if (!row.fulfillmentMode) {
      throw new ORPCError("BAD_REQUEST", {
        message: `Choose how ${row.invoiceNumber} reaches the customer first`,
      });
    }

    const retailer = input.owner.kind === "shop";
    // A consumer handoff settles Exchange empties and consumes the shop's
    // reserved stock, as the rider's delivery and the pickup do.
    if (retailer) {
      await settleRetailerCylinderHandoff(tx, {
        shopId: input.owner.id,
        invoiceId: row.id,
        actorId: input.owner.id,
        ...input.handoff,
      });
    }
    await closeDeliveryLink(tx, row.id, "delivered");
    await tx
      .update(invoice)
      .set({
        deliveryStatus: "delivered",
        deliveredAt: new Date(),
        ...(retailer ? { paymentStatus: "collected" as const } : {}),
      })
      .where(eq(invoice.id, row.id));
    const sync = await syncOrderFromDeliveredInvoice(tx, row.id, {
      // A consumer has it in hand; a wholesaler's buyer receives from its PO.
      markReceived: retailer,
    });
    if (retailer) {
      await tx
        .update(order)
        .set({ paymentStatus: "paid" })
        .where(eq(order.id, row.order.id));
    }

    return {
      success: true,
      invoiceNumber: row.invoiceNumber,
      fullyDelivered: sync.fullyDelivered,
      message: `${row.invoiceNumber} is delivered`,
    };
  }
}

/**
 * Order Cancel: an undelivered invoice becomes a full return. Its stock goes
 * back to the seller, its units are closed on the order (never invoiced
 * again), its open amount comes off the customer's due, and a processed return
 * names it. A refund owed on what was already paid is noted, not paid out
 * (Finance comes later).
 */
export type CancelInvoiceInput = {
  owner: InvoiceOwner;
  actorId: string;
  invoiceId: number;
  reason: string;
  /** B2B cancels record why (client rules 2026-12-20). */
  cancelKind?: "cancel_invoice" | "cancel_order";
};

export async function cancelInvoiceAsReturn(input: CancelInvoiceInput) {
  return db.transaction((tx) => cancelInvoiceAsReturnTx(tx, input));
}

/**
 * Buyer cancels after invoice creation (client 2026-12-20): each still-out
 * invoice becomes a supplier-side return like Order Cancel; both sides read
 * Cancel Order. Delivered invoices must use the manual return flow instead.
 */
export async function buyerCancelInvoicedPurchaseOrder(input: {
  buyerId: string;
  actorId: string;
  orderId: number;
  reason: string;
}) {
  return db.transaction(async (tx) => {
    const parent = await tx.query.order.findFirst({
      where: and(eq(order.id, input.orderId), eq(order.userId, input.buyerId)),
    });
    if (!parent?.warehouseId || parent.orderType !== "b2b") {
      throw new ORPCError("NOT_FOUND", { message: "Order not found" });
    }
    const invoiceCount = await cancelWholeOrderTx(tx, {
      orderId: parent.id,
      warehouseId: parent.warehouseId,
      actorId: input.actorId,
      reason: input.reason,
      requireOpenInvoice: true,
    });
    return { success: true, invoiceCount };
  });
}

/**
 * Client rules case 4: the customer doesn't receive or respond, so the
 * wholesaler cancels the whole order from one of its invoices. Every open
 * invoice and the un-invoiced rest are cancelled; both sides read Cancel
 * Order and each invoice is a return on the wholesaler's side only.
 */
export async function sellerCancelPurchaseOrder(input: {
  warehouseId: string;
  actorId: string;
  orderId: number;
  reason: string;
}) {
  return db.transaction(async (tx) => {
    const parent = await tx.query.order.findFirst({
      where: and(
        eq(order.id, input.orderId),
        eq(order.warehouseId, input.warehouseId),
        eq(order.orderType, "b2b"),
      ),
      columns: { id: true, orderNumber: true, status: true },
    });
    if (!parent) {
      throw new ORPCError("NOT_FOUND", { message: "Order not found" });
    }
    if (parent.status === "cancelled") {
      throw new ORPCError("BAD_REQUEST", {
        message: "This order is already cancelled",
      });
    }
    const invoiceCount = await cancelWholeOrderTx(tx, {
      orderId: parent.id,
      warehouseId: input.warehouseId,
      actorId: input.actorId,
      reason: input.reason,
      requireOpenInvoice: false,
    });
    return {
      success: true,
      invoiceCount,
      message: `Order ${parent.orderNumber} cancelled`,
    };
  });
}

/**
 * Client rules case 4, invoice only: the wholesaler cancels one undelivered
 * invoice. The rest of the order goes on; when nothing is left on it, the
 * order itself becomes Cancel Order.
 */
export async function sellerCancelInvoice(input: {
  warehouseId: string;
  actorId: string;
  invoiceId: number;
  reason: string;
}) {
  return db.transaction(async (tx) => {
    const result = await cancelInvoiceAsReturnTx(tx, {
      owner: { kind: "warehouse", id: input.warehouseId },
      actorId: input.actorId,
      invoiceId: input.invoiceId,
      reason: input.reason,
      cancelKind: "cancel_invoice",
    });
    const row = await tx.query.invoice.findFirst({
      where: eq(invoice.id, input.invoiceId),
      columns: { orderId: true },
    });
    if (row?.orderId) {
      // settleOrderProgress marks an order with every unit cancelled and
      // none delivered as "returned": that is a Cancel Order.
      await tx
        .update(order)
        .set({
          status: "cancelled",
          cancelledAt: new Date(),
          cancelKind: "cancel_order",
          dueAmount: "0.00",
        })
        .where(and(eq(order.id, row.orderId), eq(order.status, "returned")));
      // No open invoice left but quantity still to invoice: the order goes
      // back to Accepted instead of reading Invoiced (Partial).
      const open = await tx.query.invoice.findFirst({
        where: and(
          eq(invoice.orderId, row.orderId),
          ne(invoice.deliveryStatus, "returned"),
        ),
        columns: { id: true },
      });
      if (!open) {
        await tx
          .update(order)
          .set({ status: "ready_for_dispatch" })
          .where(
            and(
              eq(order.id, row.orderId),
              inArray(order.status, ["partially_invoiced", "invoiced"]),
            ),
          );
      }
    }
    return { ...result, message: `${result.invoiceNumber} is cancelled` };
  });
}

/**
 * Cancels a B2B order after invoicing: every open invoice becomes a full
 * return on the seller's side, stock held for un-invoiced units goes back,
 * and the order reads Cancel Order with nothing owed. Refused once any
 * invoice is delivered (delivered goods come back through Create Return).
 */
async function cancelWholeOrderTx(
  tx: Tx,
  input: {
    orderId: number;
    warehouseId: string;
    actorId: string;
    reason: string;
    requireOpenInvoice: boolean;
  },
) {
  // `order` has no invoices relation: load them by order id.
  const orderInvoices = await tx.query.invoice.findMany({
    where: eq(invoice.orderId, input.orderId),
    columns: { id: true, deliveryStatus: true },
  });
  if (orderInvoices.some((row) => row.deliveryStatus === "delivered")) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "Part of this order is already delivered. Use Create Return for delivered goods.",
    });
  }
  const open = orderInvoices.filter(
    (row) => !ENDED.has(row.deliveryStatus ?? ""),
  );
  if (input.requireOpenInvoice && open.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message:
        "This order has no open invoices to cancel. Use Create Return for delivered goods.",
    });
  }
  for (const inv of open) {
    await cancelInvoiceAsReturnTx(tx, {
      owner: { kind: "warehouse", id: input.warehouseId },
      actorId: input.actorId,
      invoiceId: inv.id,
      reason: input.reason,
      cancelKind: "cancel_order",
    });
  }
  await releaseUninvoicedReservations(tx, input.orderId, input.warehouseId);
  await tx
    .update(order)
    .set({
      status: "cancelled",
      cancelledAt: new Date(),
      cancelKind: "cancel_order",
      // Nothing is owed on a cancelled order, the un-invoiced part included.
      dueAmount: "0.00",
    })
    .where(eq(order.id, input.orderId));
  return open.length;
}

/**
 * Stock still held for units the seller accepted but never invoiced (a
 * partly invoiced order) goes back to the seller when the order is cancelled.
 * Invoiced units are given back by cancelInvoiceAsReturnTx.
 */
async function releaseUninvoicedReservations(
  tx: Tx,
  orderId: number,
  warehouseId: string,
) {
  const parent = await tx.query.order.findFirst({
    where: eq(order.id, orderId),
    columns: { sellerStockConsumedAt: true },
    with: { items: true },
  });
  if (!parent || parent.sellerStockConsumedAt) return;
  const lineIds = parent.items.map((item) => item.id);
  if (lineIds.length === 0) return;
  const invoiced = await tx
    .select({
      orderItemId: invoiceItem.orderItemId,
      quantity: sql<number>`COALESCE(SUM(${invoiceItem.quantity}), 0)::int`,
    })
    .from(invoiceItem)
    .where(inArray(invoiceItem.orderItemId, lineIds))
    .groupBy(invoiceItem.orderItemId);
  const invoicedByLine = new Map(
    invoiced.map((row) => [row.orderItemId, Number(row.quantity)]),
  );

  for (const line of parent.items) {
    if (!line.variantId) continue;
    const approved = line.modifiedQty ?? line.quantity;
    const remaining = approved - (invoicedByLine.get(line.id) ?? 0);
    if (approved <= 0 || remaining <= 0) continue;
    const sourceQty = round(
      line.inventoryQty != null
        ? (Number(line.inventoryQty) * remaining) / approved
        : remaining,
    );
    const cartons = await tx.query.carton.findMany({
      where: and(
        eq(carton.reservedForOrderItemId, line.id),
        eq(carton.status, "reserved"),
      ),
      columns: { id: true },
    });
    await tx
      .update(inventory)
      .set({
        availableQty: sql`${inventory.availableQty}::numeric + LEAST(${inventory.reservedQty}::numeric, ${sourceQty})`,
        reservedQty: sql`${inventory.reservedQty}::numeric - LEAST(${inventory.reservedQty}::numeric, ${sourceQty})`,
        ...(cartons.length > 0
          ? {
              inCartonQty: sql`${inventory.inCartonQty}::numeric + ${sourceQty}`,
              activeCartonCount: sql`${inventory.activeCartonCount} + ${cartons.length}`,
            }
          : {}),
      })
      .where(
        and(
          eq(inventory.ownerType, "warehouse"),
          eq(inventory.ownerId, warehouseId),
          eq(inventory.variantId, line.variantId),
        ),
      );
    if (cartons.length > 0) {
      await tx
        .update(carton)
        .set({ status: "active", reservedForOrderItemId: null, reservedAt: null })
        .where(
          inArray(
            carton.id,
            cartons.map((item) => item.id),
          ),
        );
    }
  }
}

/** The cancel inside a caller's transaction. */
export async function cancelInvoiceAsReturnTx(
  tx: Tx,
  input: CancelInvoiceInput,
) {
  {
    const row = await loadOwnInvoice(tx, input.owner, input.invoiceId);
    const parent = row.order;
    const wholesale = input.owner.kind === "warehouse";
    const linesById = new Map(parent.items.map((item) => [item.id, item]));

    let restocked = 0;
    for (const line of row.items) {
      const orderLine = line.orderItemId
        ? linesById.get(line.orderItemId)
        : undefined;
      if (!orderLine) {
        throw new ORPCError("BAD_REQUEST", {
          message: `${line.productName} can't be matched to its order line`,
        });
      }

      if (orderLine.variantId && !parent.sellerStockConsumedAt) {
        const approved = orderLine.modifiedQty ?? orderLine.quantity;
        const sourceQty = round(
          line.inventoryQty != null
            ? Number(line.inventoryQty)
            : orderLine.inventoryQty != null && approved > 0
              ? (Number(orderLine.inventoryQty) * line.quantity) / approved
              : line.quantity,
        );
        const cartons =
          wholesale && orderLine.quantityUnit === "carton"
            ? await tx.query.carton.findMany({
                where: and(
                  eq(carton.reservedForOrderItemId, orderLine.id),
                  eq(carton.status, "dispatched"),
                ),
                columns: { id: true },
                limit: line.quantity,
              })
            : [];
        // Gives back what is reserved, at most this invoice's share: an order
        // accepted before reservations existed has nothing to give back.
        const released = await tx
          .update(inventory)
          .set({
            availableQty: sql`${inventory.availableQty}::numeric + LEAST(${inventory.reservedQty}::numeric, ${sourceQty})`,
            reservedQty: sql`${inventory.reservedQty}::numeric - LEAST(${inventory.reservedQty}::numeric, ${sourceQty})`,
            ...(cartons.length > 0
              ? {
                  inCartonQty: sql`${inventory.inCartonQty}::numeric + ${sourceQty}`,
                  activeCartonCount: sql`${inventory.activeCartonCount} + ${cartons.length}`,
                }
              : {}),
          })
          .where(
            and(
              eq(inventory.ownerType, input.owner.kind),
              eq(inventory.ownerId, input.owner.id),
              eq(inventory.variantId, orderLine.variantId),
            ),
          )
          .returning({ id: inventory.id });
        if (released.length > 0) restocked += 1;
        if (cartons.length > 0) {
          await tx
            .update(carton)
            .set({
              status: "active",
              reservedForOrderItemId: null,
              reservedAt: null,
            })
            .where(
              sql`${carton.id} IN (${sql.join(
                cartons.map((item) => sql`${item.id}`),
                sql`, `,
              )})`,
            );
        }
      }

      await tx
        .update(orderItem)
        .set({ returnedQty: sql`${orderItem.returnedQty} + ${line.quantity}` })
        .where(eq(orderItem.id, orderLine.id));
    }

    const invoiceDue = Number(row.dueAmount);
    const invoicePaid = Number(row.paidAmount);
    await tx
      .update(invoice)
      .set({
        deliveryStatus: "returned",
        ...(input.cancelKind ? { cancelKind: input.cancelKind } : {}),
        dueAmount: "0.00",
        returnAmount: round(Number(row.returnAmount) + invoiceDue).toFixed(2),
      })
      .where(eq(invoice.id, row.id));
    await closeDeliveryLink(tx, row.id, "returned");

    const orderDue = Math.max(0, round(Number(parent.dueAmount) - invoiceDue));
    await tx
      .update(order)
      .set({
        dueAmount: orderDue.toFixed(2),
        returnAmount: round(Number(parent.returnAmount) + invoiceDue).toFixed(
          2,
        ),
        ...(orderDue <= 0 && Number(parent.paidAmount) > 0
          ? { paymentStatus: "paid" as const }
          : {}),
      })
      .where(eq(order.id, parent.id));

    const [created] = await tx
      .insert(orderReturn)
      .values({
        orderId: parent.id,
        invoiceId: row.id,
        userId: parent.userId,
        submittedBy: input.actorId,
        processedBy: input.actorId,
        reason: input.reason,
        returnType: "full",
        items: row.items.map((line) => ({
          orderItemId: line.orderItemId ?? 0,
          productId: line.productId,
          productName: line.productName,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          reason: input.reason,
        })),
        totalAmount: row.grandTotal,
        refundType: invoicePaid > 0 ? "adjustment" : null,
        status: "processed",
        notes: input.reason,
        adminNotes:
          invoicePaid > 0
            ? `৳${invoicePaid.toLocaleString("en-IN")} was already paid on ${row.invoiceNumber}; refund it from Finance.`
            : null,
        restocked,
        processedAt: new Date(),
      })
      .returning({ id: orderReturn.id });

    const fresh = await tx.query.order.findFirst({
      where: eq(order.id, parent.id),
    });
    if (fresh) {
      await settleOrderProgress(tx, fresh, { markReceived: !wholesale });
    }

    return {
      success: true,
      returnId: created?.id ?? null,
      invoiceNumber: row.invoiceNumber,
      message: `${row.invoiceNumber} is cancelled and returned in full`,
    };
  }
}
