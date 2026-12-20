import { db } from "@bikalpo-project/db";
import {
  inventory,
  invoice,
  order,
  orderReturn,
  type ReturnItem,
  user,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import {
  orderLineProductCode,
  orderLineSize,
} from "../routers/helpers/product-codes";
import { appendPurchaseInventoryMovement } from "./purchase-history";
import {
  calculatePurchaseReturnSplit,
} from "./purchase-return";
import { BUYER_CANCELLED_NOTE, returnNumber } from "./owner-returns";

/**
 * Retailer → wholesaler return requests (client 2026-12-20). Accept and
 * Collect are separate; stock and due change only on Collect. Settlement
 * (refund vs adjust) is recorded on the return after Collect.
 */

export const BUYER_RETURN_REASONS = [
  "damaged",
  "wrong_item",
  "expired",
  "other",
] as const;

export type BuyerReturnReason = (typeof BUYER_RETURN_REASONS)[number];

const OPEN_STATUSES = ["draft", "pending", "approved"] as const;

export function formatReturnReason(reason: string) {
  return reason
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

type ReturnableLine = {
  orderItemId: number;
  productId: number;
  productName: string;
  variantId: number | null;
  productCode: string | null;
  variantLabel: string;
  orderedQty: number;
  returnableQty: number;
  unitPrice: string;
};

import { computeLineReturnableQty } from "./buyer-return-qty";

export { computeLineReturnableQty } from "./buyer-return-qty";

/** Units per order line already in a buyer return on this invoice. */
async function returnedQtyOnInvoice(invoiceId: number, skipReturnId?: number) {
  const rows = await db.query.orderReturn.findMany({
    where: and(
      eq(orderReturn.invoiceId, invoiceId),
      eq(orderReturn.requestedByBuyer, true),
      inArray(orderReturn.status, [...OPEN_STATUSES, "collected"]),
      skipReturnId ? ne(orderReturn.id, skipReturnId) : undefined,
    ),
    columns: { id: true, items: true },
  });
  const totals = new Map<number, number>();
  for (const row of rows) {
    for (const item of row.items ?? []) {
      totals.set(
        item.orderItemId,
        (totals.get(item.orderItemId) ?? 0) + (Number(item.quantity) || 0),
      );
    }
  }
  return totals;
}

async function loadBuyerInvoice(buyerId: string, invoiceId: number) {
  const row = await db.query.invoice.findFirst({
    where: eq(invoice.id, invoiceId),
    with: {
      items: {
        with: {
          orderItem: {
            columns: {
              id: true,
              productId: true,
              productName: true,
              variantId: true,
              targetVariantId: true,
              quantity: true,
              modifiedQty: true,
              deliveredQty: true,
              returnedQty: true,
              unitPrice: true,
              productSize: true,
              quantityUnit: true,
              cylinderSaleMode: true,
            },
            with: {
              product: {
                columns: { id: true },
                with: {
                  coreProduct: { columns: { catalogCode: true } },
                  variantPrices: {
                    columns: {
                      variantOptionId: true,
                      brandId: true,
                      saleTypePrices: true,
                    },
                  },
                },
              },
              variant: {
                columns: {
                  unitLabel: true,
                  brandId: true,
                  exchangeEnabled: true,
                  sourceVariantOptionId: true,
                },
                with: { sourceVariantOption: true },
              },
            },
          },
          product: {
            columns: { id: true },
            with: {
              coreProduct: { columns: { catalogCode: true } },
              variantPrices: {
                columns: {
                  variantOptionId: true,
                  brandId: true,
                  saleTypePrices: true,
                },
              },
            },
          },
          variant: {
            columns: {
              unitLabel: true,
              brandId: true,
              exchangeEnabled: true,
              sourceVariantOptionId: true,
            },
            with: { sourceVariantOption: true },
          },
        },
      },
      order: true,
    },
  });
  const parent = row?.order;
  if (
    !row ||
    !parent ||
    parent.userId !== buyerId ||
    parent.orderType !== "b2b" ||
    !parent.warehouseId
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }
  if (row.deliveryStatus !== "delivered") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only delivered invoices can be returned",
    });
  }
  return row;
}

export async function listBuyerReturnableInvoices(buyerId: string) {
  const orders = await db.query.order.findMany({
    where: and(
      eq(order.userId, buyerId),
      eq(order.orderType, "b2b"),
      sql`${order.warehouseId} IS NOT NULL`,
    ),
    columns: { id: true, orderNumber: true, warehouseId: true },
    orderBy: [desc(order.createdAt)],
    limit: 200,
  });
  // `order` has no invoices relation: load them by order id.
  const orderIds = orders.map((row) => row.id);
  const invoiceRows = orderIds.length
    ? await db.query.invoice.findMany({
        where: inArray(invoice.orderId, orderIds),
        columns: {
          id: true,
          orderId: true,
          invoiceNumber: true,
          deliveryStatus: true,
          grandTotal: true,
          createdAt: true,
        },
      })
    : [];
  const invoicesByOrder = new Map<number, typeof invoiceRows>();
  for (const row of invoiceRows) {
    const list = invoicesByOrder.get(row.orderId) ?? [];
    list.push(row);
    invoicesByOrder.set(row.orderId, list);
  }
  const warehouseIds = [
    ...new Set(orders.map((row) => row.warehouseId).filter(Boolean) as string[]),
  ];
  const suppliers =
    warehouseIds.length > 0
      ? await db.query.user.findMany({
          where: (table, { inArray: within }) => within(table.id, warehouseIds),
          columns: {
            id: true,
            name: true,
            warehouseName: true,
            phoneNumber: true,
          },
        })
      : [];
  const supplierNames = new Map(
    suppliers.map((row) => [
      row.id,
      row.warehouseName || row.name,
    ]),
  );

  return orders.flatMap((parent) =>
    (invoicesByOrder.get(parent.id) ?? [])
      .filter((inv) => inv.deliveryStatus === "delivered")
      .map((inv) => ({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      orderId: parent.id,
      orderNumber: parent.orderNumber,
      supplierName: supplierNames.get(parent.warehouseId ?? "") ?? "Supplier",
      amount: Number(inv.grandTotal) || 0,
      createdAt: inv.createdAt,
    })),
  );
}

export async function getBuyerReturnableInvoice(input: {
  buyerId: string;
  invoiceId: number;
  /** The return being edited, accepted or shown: its own units don't count. */
  skipReturnId?: number;
}) {
  const row = await loadBuyerInvoice(input.buyerId, input.invoiceId);
  const reserved = await returnedQtyOnInvoice(row.id, input.skipReturnId);
  const lines: ReturnableLine[] = row.items.map((line) => {
    const orderLine = line.orderItem;
    if (!orderLine) {
      throw new ORPCError("BAD_REQUEST", {
        message: "Invoice line is missing its order item",
      });
    }
    const codeLine = {
      cylinderSaleMode: orderLine.cylinderSaleMode,
      product: line.product ?? orderLine.product,
      variant: line.variant ?? orderLine.variant,
    };
    const returnableQty = computeLineReturnableQty({
      invoiceLineQty: Number(line.quantity) || 0,
      alreadyInReturns: reserved.get(orderLine.id) ?? 0,
    });
    return {
      orderItemId: orderLine.id,
      productId: line.productId,
      productName: line.productName,
      variantId: orderLine.variantId,
      productCode: orderLineProductCode(codeLine),
      variantLabel: orderLineSize(codeLine as never) ?? "—",
      orderedQty: returnableQty,
      returnableQty,
      unitPrice: line.unitPrice,
    };
  });
  const parent = row.order;
  const supplier = await db.query.user.findFirst({
    where: eq(user.id, parent.warehouseId!),
    columns: {
      name: true,
      warehouseName: true,
      phoneNumber: true,
    },
  });
  return {
    invoiceId: row.id,
    invoiceNumber: row.invoiceNumber,
    orderId: parent.id,
    orderNumber: parent.orderNumber,
    date: row.createdAt,
    supplier: {
      name: supplier?.warehouseName || supplier?.name || "Supplier",
      phone: supplier?.phoneNumber ?? null,
    },
    lines,
  };
}

function buildReturnItems(
  lines: Array<{
    orderItemId: number;
    returnQty: number;
  }>,
  catalog: ReturnableLine[],
  reason: string,
): ReturnItem[] {
  const byId = new Map(catalog.map((line) => [line.orderItemId, line]));
  const items: ReturnItem[] = [];
  for (const line of lines) {
    if (line.returnQty <= 0) continue;
    const meta = byId.get(line.orderItemId);
    if (!meta) {
      throw new ORPCError("BAD_REQUEST", { message: "Unknown order line" });
    }
    if (line.returnQty > meta.returnableQty) {
      throw new ORPCError("BAD_REQUEST", {
        message: `${meta.productName} can't return more than ${meta.returnableQty}`,
      });
    }
    items.push({
      orderItemId: meta.orderItemId,
      productId: meta.productId,
      productName: meta.productName,
      quantity: line.returnQty,
      unitPrice: meta.unitPrice,
      variantId: meta.variantId ?? undefined,
      productCode: meta.productCode,
      reason,
    });
  }
  if (items.length === 0) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Add a return quantity for at least one product",
    });
  }
  return items;
}

function subtotal(items: ReturnItem[]) {
  return roundMoney(
    items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * Number(item.quantity),
      0,
    ),
  );
}

export type SaveBuyerReturnDraftInput = {
  invoiceId: number;
  returnId?: number;
  returnRef?: string;
  reason: BuyerReturnReason;
  notes?: string | null;
  attachments?: string[];
  lines: Array<{ orderItemId: number; returnQty: number }>;
  buyerId: string;
  actorId: string;
};

export async function saveBuyerReturnDraft(input: SaveBuyerReturnDraftInput) {
  const catalog = await getBuyerReturnableInvoice({
    buyerId: input.buyerId,
    invoiceId: input.invoiceId,
    skipReturnId: input.returnId,
  });
  if (!BUYER_RETURN_REASONS.includes(input.reason)) {
    throw new ORPCError("BAD_REQUEST", { message: "Choose a return reason" });
  }
  const items = buildReturnItems(input.lines, catalog.lines, input.reason);
  const parent = await loadBuyerInvoice(input.buyerId, input.invoiceId);
  const total = subtotal(items).toFixed(2);

  if (input.returnId) {
    const existing = await db.query.orderReturn.findFirst({
      where: eq(orderReturn.id, input.returnId),
    });
    if (
      !existing ||
      existing.orderId !== parent.orderId ||
      existing.invoiceId !== input.invoiceId ||
      !existing.requestedByBuyer ||
      existing.userId !== input.buyerId ||
      existing.status !== "draft"
    ) {
      throw new ORPCError("NOT_FOUND", { message: "Draft return not found" });
    }
    const [updated] = await db
      .update(orderReturn)
      .set({
        reason: formatReturnReason(input.reason),
        returnType: "partial",
        items,
        totalAmount: total,
        notes: input.notes?.slice(0, 50) ?? null,
        attachments:
          input.attachments && input.attachments.length > 0
            ? input.attachments
            : null,
        returnRef:
          input.returnRef?.trim() ||
          existing.returnRef ||
          returnNumber(existing.id, existing.createdAt),
      })
      .where(eq(orderReturn.id, input.returnId))
      .returning();
    return { returnId: updated!.id, status: updated!.status };
  }

  const [created] = await db
    .insert(orderReturn)
    .values({
      orderId: parent.orderId,
      invoiceId: input.invoiceId,
      userId: input.buyerId,
      submittedBy: input.actorId,
      reason: formatReturnReason(input.reason),
      returnType: "partial",
      items,
      totalAmount: total,
      status: "draft",
      notes: input.notes?.slice(0, 50) ?? null,
      attachments:
        input.attachments && input.attachments.length > 0
          ? input.attachments
          : null,
      requestedByBuyer: true,
    })
    .returning();

  const ref =
    input.returnRef?.trim() || returnNumber(created!.id, created!.createdAt);
  await db
    .update(orderReturn)
    .set({ returnRef: ref })
    .where(eq(orderReturn.id, created!.id));

  return { returnId: created!.id, status: created!.status };
}

export async function submitBuyerReturn(input: SaveBuyerReturnDraftInput) {
  const saved = await saveBuyerReturnDraft(input);
  const [updated] = await db
    .update(orderReturn)
    .set({ status: "pending" })
    .where(
      and(
        eq(orderReturn.id, saved.returnId),
        eq(orderReturn.status, "draft"),
      ),
    )
    .returning();
  if (!updated) {
    throw new ORPCError("BAD_REQUEST", { message: "Return is no longer a draft" });
  }
  return { returnId: updated.id, status: updated.status };
}

export async function cancelBuyerReturnRequest(input: {
  buyerId: string;
  returnId: number;
}) {
  const row = await db.query.orderReturn.findFirst({
    where: eq(orderReturn.id, input.returnId),
  });
  if (
    !row ||
    !row.requestedByBuyer ||
    row.userId !== input.buyerId ||
    !["draft", "pending"].includes(row.status)
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Return request not found" });
  }
  if (row.status === "draft") {
    await db.delete(orderReturn).where(eq(orderReturn.id, input.returnId));
    return { success: true, removed: true };
  }
  await db
    .update(orderReturn)
    .set({
      status: "rejected",
      adminNotes: BUYER_CANCELLED_NOTE,
      processedAt: new Date(),
    })
    .where(eq(orderReturn.id, input.returnId));
  return { success: true, removed: false };
}

export async function getBuyerReturnRequest(input: {
  buyerId: string;
  returnId: number;
}) {
  const row = await db.query.orderReturn.findFirst({
    where: and(
      eq(orderReturn.id, input.returnId),
      eq(orderReturn.userId, input.buyerId),
      eq(orderReturn.requestedByBuyer, true),
    ),
    with: { invoice: { columns: { id: true, invoiceNumber: true } } },
  });
  if (!row || !row.invoiceId) {
    throw new ORPCError("NOT_FOUND", { message: "Return not found" });
  }
  const catalog = await getBuyerReturnableInvoice({
    buyerId: input.buyerId,
    invoiceId: row.invoiceId,
    skipReturnId: row.id,
  });
  const itemMap = new Map(
    (row.items ?? []).map((item) => [item.orderItemId, item]),
  );
  return {
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    returnRef: row.returnRef ?? returnNumber(row.id, row.createdAt),
    status: row.status,
    reason: row.reason,
    notes: row.notes,
    attachments: row.attachments ?? [],
    totalAmount: Number(row.totalAmount) || 0,
    invoice: catalog,
    lines: catalog.lines.map((line) => ({
      ...line,
      returnQty: itemMap.get(line.orderItemId)?.quantity ?? 0,
    })),
    settlement: row.settlement,
    settlementAmount: row.settlementAmount
      ? Number(row.settlementAmount)
      : null,
    editable: row.status === "draft",
    readOnly: row.status !== "draft",
  };
}

async function loadSellerReturn(warehouseId: string, returnId: number) {
  const row = await db.query.orderReturn.findFirst({
    where: eq(orderReturn.id, returnId),
    with: {
      order: { with: { items: true } },
      invoice: true,
    },
  });
  if (
    !row?.order ||
    row.order.warehouseId !== warehouseId ||
    row.order.orderType !== "b2b" ||
    !row.requestedByBuyer
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Return request not found" });
  }
  return row;
}

export async function acceptBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
  lines: Array<{ orderItemId: number; returnQty: number }>;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only pending requests can be accepted",
    });
  }
  if (!row.invoiceId) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no invoice" });
  }
  const catalog = await getBuyerReturnableInvoice({
    buyerId: row.userId,
    invoiceId: row.invoiceId,
    skipReturnId: row.id,
  });
  const requested = input.lines.length
    ? input.lines
    : (row.items ?? []).map((item) => ({
        orderItemId: item.orderItemId,
        returnQty: item.quantity,
      }));
  const reasonKey = BUYER_RETURN_REASONS.find((value) =>
    row.reason.toLowerCase().includes(value.replace("_", " ")),
  ) ?? "other";
  const items = buildReturnItems(requested, catalog.lines, reasonKey);
  const [updated] = await db
    .update(orderReturn)
    .set({
      status: "approved",
      items,
      totalAmount: subtotal(items).toFixed(2),
      processedBy: input.actorId,
      processedAt: new Date(),
    })
    .where(
      and(eq(orderReturn.id, input.returnId), eq(orderReturn.status, "pending")),
    )
    .returning();
  if (!updated) {
    throw new ORPCError("BAD_REQUEST", { message: "Return was already updated" });
  }
  return { success: true, returnId: updated.id };
}

export async function rejectBuyerReturnRequest(input: {
  warehouseId: string;
  returnId: number;
  reason: string;
  actorId: string;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "pending") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only pending requests can be rejected",
    });
  }
  await db
    .update(orderReturn)
    .set({
      status: "rejected",
      adminNotes: input.reason.trim(),
      processedBy: input.actorId,
      processedAt: new Date(),
    })
    .where(eq(orderReturn.id, input.returnId));
  return { success: true };
}

export async function collectBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "approved") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Accept the return before collecting goods",
    });
  }
  if (!row.invoiceId || !row.items?.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no items" });
  }
  const parent = row.order;
  const buyerId = parent.userId;
  const linesById = new Map(parent.items.map((item) => [item.id, item]));

  await db.transaction(async (tx) => {
    let restocked = 0;
    for (const item of row.items ?? []) {
      const orderLine = linesById.get(item.orderItemId);
      if (!orderLine?.variantId) {
        throw new ORPCError("BAD_REQUEST", {
          message: `${item.productName} has no variant snapshot`,
        });
      }
      const qty = Number(item.quantity);
      const buyerVariantId = orderLine.targetVariantId ?? orderLine.variantId;
      const buyerInventory = await tx.query.inventory.findFirst({
        where: and(
          eq(inventory.ownerType, "shop"),
          eq(inventory.ownerId, buyerId),
          eq(inventory.variantId, buyerVariantId),
        ),
      });
      if (!buyerInventory || Number(buyerInventory.availableQty) < qty) {
        throw new ORPCError("BAD_REQUEST", {
          message: `${item.productName} does not have enough stock at your shop to return`,
        });
      }
      const quantityAfter = Number(buyerInventory.availableQty) - qty;
      await tx
        .update(inventory)
        .set({
          availableQty: quantityAfter.toFixed(4),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(inventory.id, buyerInventory.id),
            sql`${inventory.availableQty}::numeric >= ${qty}`,
          ),
        );
      await appendPurchaseInventoryMovement(tx, {
        createdById: input.actorId,
        idempotencyKey: `return:${input.returnId}:item:${item.orderItemId}:collect`,
        orderId: parent.id,
        orderItemId: item.orderItemId,
        ownerId: buyerId,
        ownerType: "shop",
        quantity: qty,
        quantityAfter,
        reason: "purchase_return",
        reference: row.returnRef ?? `RET-${input.returnId}`,
        totalCost: roundMoney(qty * Number(item.unitPrice)),
        unit: orderLine.inventoryUnit ?? orderLine.quantityUnit ?? "unit",
        unitCost: Number(item.unitPrice),
        variantId: buyerVariantId,
      });

      // Seller stock is kept in base units (e.g. pieces when sold in
      // cartons): convert with the line's inventory qty per sale unit.
      const saleQty = Number(orderLine.modifiedQty ?? orderLine.quantity) || 0;
      const baseQty = Number(orderLine.inventoryQty ?? 0);
      const sellerQty =
        saleQty > 0 && baseQty > 0
          ? Math.round(((baseQty * qty) / saleQty) * 100) / 100
          : qty;
      await tx
        .insert(inventory)
        .values({
          ownerType: "warehouse",
          ownerId: input.warehouseId,
          variantId: orderLine.variantId,
          availableQty: String(sellerQty),
        })
        .onConflictDoUpdate({
          target: [inventory.ownerType, inventory.ownerId, inventory.variantId],
          set: {
            availableQty: sql`${inventory.availableQty}::numeric + ${sellerQty}`,
            updatedAt: new Date(),
          },
        });
      restocked += 1;
      // order_item.returned_qty is left alone: it counts units cancelled
      // before delivery. The collected return row records what came back.
    }

    await tx
      .update(orderReturn)
      .set({
        status: "collected",
        collectedAt: new Date(),
        collectedBy: input.actorId,
        restocked,
      })
      .where(
        and(eq(orderReturn.id, input.returnId), eq(orderReturn.status, "approved")),
      );
  });

  return { success: true };
}

export async function settleBuyerReturnRequest(input: {
  warehouseId: string;
  actorId: string;
  returnId: number;
  settlement: "refund" | "adjust";
  amount: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (row.status !== "collected") {
    throw new ORPCError("BAD_REQUEST", {
      message: "Collect the goods before settling",
    });
  }
  if (row.settlement) {
    throw new ORPCError("BAD_REQUEST", {
      message: "This return is already settled",
    });
  }
  if (!row.invoiceId) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no invoice" });
  }
  const amount = roundMoney(Math.max(0, input.amount));
  const returnValue = roundMoney(Number(row.totalAmount) || 0);
  if (amount > returnValue) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Settlement can't exceed the return subtotal",
    });
  }

  const inv = await db.query.invoice.findFirst({
    where: eq(invoice.id, row.invoiceId),
  });
  if (!inv) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }

  const split = calculatePurchaseReturnSplit({
    dueAmount: Number(inv.dueAmount),
    paidAmount: Number(inv.paidAmount),
    returnValue: amount,
  });

  await db.transaction(async (tx) => {
    // Claim the return first so a double click can't settle it twice.
    const claimed = await tx
      .update(orderReturn)
      .set({ settlement: input.settlement })
      .where(
        and(eq(orderReturn.id, input.returnId), isNull(orderReturn.settlement)),
      )
      .returning({ id: orderReturn.id });
    if (claimed.length === 0) {
      throw new ORPCError("BAD_REQUEST", {
        message: "This return is already settled",
      });
    }
    // Refund or Adjust, the return first comes off what is still due on the
    // invoice: money never paid can't be refunded. Only the part already paid
    // is owed back to the buyer.
    if (split.payableReversal > 0) {
      const invoiceDue = Math.max(
        0,
        roundMoney(Number(inv.dueAmount) - split.payableReversal),
      );
      await tx
        .update(invoice)
        .set({
          dueAmount: invoiceDue.toFixed(2),
          returnAmount: roundMoney(
            Number(inv.returnAmount) + split.payableReversal,
          ).toFixed(2),
        })
        .where(eq(invoice.id, inv.id));
      const parent = row.order;
      const orderDue = Math.max(
        0,
        roundMoney(Number(parent.dueAmount) - split.payableReversal),
      );
      await tx
        .update(order)
        .set({
          dueAmount: orderDue.toFixed(2),
          returnAmount: roundMoney(
            Number(parent.returnAmount) + split.payableReversal,
          ).toFixed(2),
        })
        .where(eq(order.id, parent.id));
    }

    const taka = (value: number) => `৳${value.toLocaleString("en-IN")}`;
    const refundNote = [
      split.payableReversal > 0
        ? `${taka(split.payableReversal)} taken off the invoice due.`
        : null,
      split.refundReceivable > 0
        ? `${taka(split.refundReceivable)} to give back to the buyer; pay from Finance.`
        : null,
    ]
      .filter(Boolean)
      .join(" ");

    await tx
      .update(orderReturn)
      .set({
        settlement: input.settlement,
        settlementAmount: amount.toFixed(2),
        refundType: input.settlement === "adjust" ? "adjustment" : "cash",
        adminNotes: refundNote || null,
        processedBy: input.actorId,
      })
      .where(eq(orderReturn.id, input.returnId));
  });

  return { success: true };
}

export async function getSellerBuyerReturnRequest(input: {
  warehouseId: string;
  returnId: number;
}) {
  const row = await loadSellerReturn(input.warehouseId, input.returnId);
  if (!row.invoiceId) {
    throw new ORPCError("BAD_REQUEST", { message: "Return has no invoice" });
  }
  const catalog = await getBuyerReturnableInvoice({
    buyerId: row.userId,
    invoiceId: row.invoiceId,
    skipReturnId: row.id,
  });
  const itemMap = new Map(
    (row.items ?? []).map((item) => [item.orderItemId, item]),
  );
  const buyer = await db.query.user.findFirst({
    where: eq(user.id, row.userId),
    columns: { name: true, shopName: true, phoneNumber: true },
  });
  return {
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    returnRef: row.returnRef ?? returnNumber(row.id, row.createdAt),
    status: row.status,
    reason: row.reason,
    notes: row.notes,
    attachments: row.attachments ?? [],
    totalAmount: Number(row.totalAmount) || 0,
    settlement: row.settlement,
    settlementAmount: row.settlementAmount
      ? Number(row.settlementAmount)
      : null,
    adminNotes: row.adminNotes,
    buyer: {
      name: buyer?.shopName || buyer?.name || "Customer",
      phone: buyer?.phoneNumber ?? null,
    },
    invoice: catalog,
    lines: catalog.lines.map((line) => ({
      ...line,
      returnQty: itemMap.get(line.orderItemId)?.quantity ?? 0,
    })),
    canAccept: row.status === "pending",
    canReject: row.status === "pending",
    canCollect: row.status === "approved",
    canSettle: row.status === "collected" && !row.settlement,
  };
}

export async function listPendingBuyerReturnRequests(warehouseId: string) {
  const rows = await db
    .select({
      id: orderReturn.id,
      createdAt: orderReturn.createdAt,
      status: orderReturn.status,
      totalAmount: orderReturn.totalAmount,
      invoiceId: orderReturn.invoiceId,
      buyerId: order.userId,
    })
    .from(orderReturn)
    .innerJoin(order, eq(order.id, orderReturn.orderId))
    .where(
      and(
        eq(order.warehouseId, warehouseId),
        eq(order.orderType, "b2b"),
        eq(orderReturn.requestedByBuyer, true),
        inArray(orderReturn.status, ["pending", "approved"]),
      ),
    )
    .orderBy(desc(orderReturn.createdAt))
    .limit(100);

  const names = await db.query.user.findMany({
    where: (table, { inArray: within }) =>
      within(table.id, rows.map((row) => row.buyerId)),
    columns: { id: true, name: true, shopName: true },
  });
  const buyerNames = new Map(
    names.map((row) => [row.id, row.shopName || row.name]),
  );

  return rows.map((row) => ({
    returnId: row.id,
    returnNumber: returnNumber(row.id, row.createdAt),
    status: row.status,
    amount: Number(row.totalAmount) || 0,
    buyerName: buyerNames.get(row.buyerId) ?? "Customer",
    invoiceId: row.invoiceId,
  }));
}