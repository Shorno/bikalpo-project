import { db } from "@bikalpo-project/db";
import {
  carton,
  deliveryGroup,
  deliveryGroupInvoice,
  inventory,
  invoice,
  order,
  orderItem,
  orderReturn,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, count, eq, sql } from "drizzle-orm";
import {
  settleOrderProgress,
  syncOrderFromDeliveredInvoice,
} from "../routers/helpers/invoice-fulfillment";

/**
 * What the owner can do to an invoice himself, without a rider (client
 * 2026-12-18): complete it, or cancel it as a full return. The rider's own
 * delivery and return flow is untouched.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const ENDED = new Set(["delivered", "returned"]);
const round = (value: number) => Math.round(value * 100) / 100;

async function loadOwnInvoice(tx: Tx, warehouseId: string, invoiceId: number) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${invoiceId})`);
  const row = await tx.query.invoice.findFirst({
    where: eq(invoice.id, invoiceId),
    with: { items: true, order: { with: { items: true } } },
  });
  if (
    !row?.order ||
    row.order.warehouseId !== warehouseId ||
    row.order.orderType !== "b2b"
  ) {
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
export async function completeInvoiceByOwner(input: {
  warehouseId: string;
  invoiceId: number;
}) {
  return db.transaction((tx) => completeInvoiceByOwnerTx(tx, input));
}

/** The completion inside a caller's transaction. */
export async function completeInvoiceByOwnerTx(
  tx: Tx,
  input: { warehouseId: string; invoiceId: number },
) {
  {
    const row = await loadOwnInvoice(tx, input.warehouseId, input.invoiceId);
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

    await closeDeliveryLink(tx, row.id, "delivered");
    await tx
      .update(invoice)
      .set({ deliveryStatus: "delivered", deliveredAt: new Date() })
      .where(eq(invoice.id, row.id));
    const sync = await syncOrderFromDeliveredInvoice(tx, row.id, {
      markReceived: false,
    });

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
  warehouseId: string;
  actorId: string;
  invoiceId: number;
  reason: string;
};

export async function cancelInvoiceAsReturn(input: CancelInvoiceInput) {
  return db.transaction((tx) => cancelInvoiceAsReturnTx(tx, input));
}

/** The cancel inside a caller's transaction. */
export async function cancelInvoiceAsReturnTx(
  tx: Tx,
  input: CancelInvoiceInput,
) {
  {
    const row = await loadOwnInvoice(tx, input.warehouseId, input.invoiceId);
    const parent = row.order;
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
          orderLine.quantityUnit === "carton"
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
              eq(inventory.ownerType, "warehouse"),
              eq(inventory.ownerId, input.warehouseId),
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
    if (fresh) await settleOrderProgress(tx, fresh, { markReceived: false });

    return {
      success: true,
      returnId: created?.id ?? null,
      invoiceNumber: row.invoiceNumber,
      message: `${row.invoiceNumber} is cancelled and returned in full`,
    };
  }
}
