import type { db } from "@bikalpo-project/db";
import {
  emptyPackMovement,
  emptyPackStock,
  orderItem,
} from "@bikalpo-project/db/schema";
import { and, eq, sql } from "drizzle-orm";

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type EmptyPackOwnerType = "shop" | "warehouse";

export function warehouseExchangeEmptyCreditQty(line: {
  /** The customer brought no empty for these and paid the New price. */
  convertedToNewQty?: number | null;
  cylinderSaleMode?: string | null;
  modifiedQty?: number | null;
  quantity: number;
  /** Returned units bring no empty back (client 2026-12-18). */
  returnedQty?: number | null;
}) {
  if (line.cylinderSaleMode !== "exchange") return 0;
  return Math.max(
    0,
    (line.modifiedQty ?? line.quantity) -
      (line.returnedQty ?? 0) -
      (line.convertedToNewQty ?? 0),
  );
}

type EmptyPackMove = {
  ownerType: EmptyPackOwnerType;
  ownerId: string;
  variantId: number | null;
  /** One move per key, so a repeated step never counts twice. */
  sourceKey: string;
  orderId?: number | null;
  orderItemId?: number | null;
  actorId?: string | null;
  notes: string;
  /**
   * exchange_in: from a customer, or back to that customer when below zero.
   * supplier_return: to a supplier, or back from that one when below zero.
   */
  movementType: "exchange_in" | "supplier_return";
  quantity: number;
};

/**
 * Moves empties in or out once. The stock never goes below zero: a shop can
 * hand over empties it had before it started counting them here.
 */
async function moveEmptyPack(tx: DbTransaction, move: EmptyPackMove) {
  const quantity = Math.round(move.quantity);
  if (!move.variantId || !quantity) return false;
  const inserted = await tx
    .insert(emptyPackMovement)
    .values({
      ownerType: move.ownerType,
      ownerId: move.ownerId,
      variantId: move.variantId,
      movementType: move.movementType,
      quantity,
      orderId: move.orderId ?? null,
      orderItemId: move.orderItemId ?? null,
      sourceKey: move.sourceKey,
      notes: move.notes,
      createdBy: move.actorId ?? null,
    })
    .onConflictDoNothing({ target: emptyPackMovement.sourceKey })
    .returning({ id: emptyPackMovement.id });
  if (inserted.length === 0) return false;

  const toSupplier = move.movementType === "supplier_return" ? quantity : 0;
  const change = toSupplier === 0 ? quantity : -quantity;
  await tx
    .insert(emptyPackStock)
    .values({
      ownerType: move.ownerType,
      ownerId: move.ownerId,
      variantId: move.variantId,
      availableQty: Math.max(0, change),
      returnedQty: Math.max(0, toSupplier),
    })
    .onConflictDoUpdate({
      target: [
        emptyPackStock.ownerType,
        emptyPackStock.ownerId,
        emptyPackStock.variantId,
      ],
      set: {
        availableQty: sql`GREATEST(0, ${emptyPackStock.availableQty} + ${change})`,
        returnedQty: sql`GREATEST(0, ${emptyPackStock.returnedQty} + ${toSupplier})`,
        updatedAt: new Date(),
      },
    });
  return true;
}

/**
 * Adds the empty cylinder received for an Exchange exactly once per order line.
 * The filled cylinder is handled by the normal inventory reservation/consume flow.
 */
export async function creditExchangeEmptyPack(
  tx: DbTransaction,
  input: {
    ownerType: EmptyPackOwnerType;
    ownerId: string;
    orderId: number;
    orderItemId: number;
    variantId: number | null;
    quantity: number;
    actorId?: string | null;
    notes?: string;
  },
) {
  if (input.quantity <= 0) return false;
  return moveEmptyPack(tx, {
    ...input,
    movementType: "exchange_in",
    sourceKey: `exchange:${input.ownerType}:${input.ownerId}:${input.orderItemId}`,
    notes: input.notes ?? "Empty cylinder received through Exchange sale",
  });
}

/**
 * The buyer's side of an Exchange order: the empties go to the wholesaler when
 * the full cylinders come into the buyer's stock. An order can be received in
 * parts, so each call gives only what an earlier one did not.
 */
export async function giveEmptiesForReceivedOrder(
  tx: DbTransaction,
  input: { ownerType: EmptyPackOwnerType; ownerId: string; orderId: number },
) {
  const lines = await tx.query.orderItem.findMany({
    where: and(
      eq(orderItem.orderId, input.orderId),
      eq(orderItem.cylinderSaleMode, "exchange"),
    ),
  });
  for (const line of lines) {
    const received = line.receivedQty ?? line.modifiedQty ?? line.quantity;
    const key = `exchange-given:${input.ownerType}:${input.ownerId}:${line.id}:`;
    const [given] = await tx
      .select({
        quantity: sql<string>`coalesce(sum(${emptyPackMovement.quantity}), 0)`,
      })
      .from(emptyPackMovement)
      .where(
        and(
          eq(emptyPackMovement.orderItemId, line.id),
          sql`starts_with(${emptyPackMovement.sourceKey}, ${key})`,
        ),
      );
    const quantity = received - Number(given?.quantity ?? 0);
    if (quantity <= 0) continue;
    await moveEmptyPack(tx, {
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      variantId: line.targetVariantId,
      movementType: "supplier_return",
      quantity,
      orderId: input.orderId,
      orderItemId: line.id,
      sourceKey: `${key}${received}`,
      notes: "Empty cylinder given for an Exchange purchase",
    });
  }
}

/** Empties given to a supplier added by hand ("Empty return" on the bill). */
export async function giveEmptiesForSupplierBill(
  tx: DbTransaction,
  input: {
    ownerType: EmptyPackOwnerType;
    ownerId: string;
    purchaseItemId: number;
    variantId: number;
    quantity: number;
    actorId?: string | null;
    /** The bill is cancelled, so the empties come back. */
    cancelled?: boolean;
  },
) {
  const { cancelled, purchaseItemId, quantity, ...owner } = input;
  if (quantity <= 0) return false;
  return moveEmptyPack(tx, {
    ...owner,
    movementType: "supplier_return",
    quantity: cancelled ? -quantity : quantity,
    sourceKey: `purchase-given${cancelled ? "-cancelled" : ""}:${purchaseItemId}`,
    notes: cancelled
      ? "Empty cylinder received back: Exchange purchase cancelled"
      : "Empty cylinder given for an Exchange purchase",
  });
}

/**
 * A full cylinder sold on Exchange came back, so its empty goes back to the
 * buyer. `buyer` is the shop or wholesaler that bought it, if it keeps stock.
 */
export async function returnExchangeEmpties(
  tx: DbTransaction,
  input: {
    returnId: number;
    line: Pick<
      typeof orderItem.$inferSelect,
      | "id"
      | "orderId"
      | "variantId"
      | "targetVariantId"
      | "cylinderSaleMode"
      | "convertedToNewQty"
      | "modifiedQty"
      | "quantity"
    >;
    quantity: number;
    seller: { ownerType: EmptyPackOwnerType; ownerId: string };
    buyer?: { ownerType: EmptyPackOwnerType; ownerId: string };
    actorId?: string | null;
  },
) {
  const { line } = input;
  const quantity = Math.min(
    input.quantity,
    warehouseExchangeEmptyCreditQty(line),
  );
  if (quantity <= 0) return;
  const move = {
    orderId: line.orderId,
    orderItemId: line.id,
    actorId: input.actorId,
    quantity: -quantity,
  };
  await moveEmptyPack(tx, {
    ...move,
    ...input.seller,
    variantId: line.variantId,
    movementType: "exchange_in",
    sourceKey: `exchange-return:${input.returnId}:${line.id}:seller`,
    notes: "Empty cylinder given back: Exchange sale returned",
  });
  if (!input.buyer) return;
  await moveEmptyPack(tx, {
    ...move,
    ...input.buyer,
    variantId: line.targetVariantId ?? line.variantId,
    movementType: "supplier_return",
    sourceKey: `exchange-return:${input.returnId}:${line.id}:buyer`,
    notes: "Empty cylinder received back: Exchange purchase returned",
  });
}

/** Credits every Exchange line once after a B2B order is completely delivered. */
export async function creditWarehouseExchangeOrder(
  tx: DbTransaction,
  input: { warehouseId: string; orderId: number; actorId?: string | null },
) {
  await creditOwnerExchangeOrder(tx, {
    ownerType: "warehouse",
    ownerId: input.warehouseId,
    orderId: input.orderId,
    actorId: input.actorId,
  });
}

/** Credits every Exchange line once after a B2C order is completely delivered. */
export async function creditRetailerExchangeOrder(
  tx: DbTransaction,
  input: { shopId: string; orderId: number; actorId?: string | null },
) {
  await creditOwnerExchangeOrder(tx, {
    ownerType: "shop",
    ownerId: input.shopId,
    orderId: input.orderId,
    actorId: input.actorId,
  });
}

async function creditOwnerExchangeOrder(
  tx: DbTransaction,
  input: {
    ownerType: EmptyPackOwnerType;
    ownerId: string;
    orderId: number;
    actorId?: string | null;
  },
) {
  const lines = await tx.query.orderItem.findMany({
    where: and(
      eq(orderItem.orderId, input.orderId),
      eq(orderItem.cylinderSaleMode, "exchange"),
    ),
  });
  for (const line of lines) {
    await creditExchangeEmptyPack(tx, {
      ownerType: input.ownerType,
      ownerId: input.ownerId,
      orderId: input.orderId,
      orderItemId: line.id,
      variantId: line.variantId,
      quantity: warehouseExchangeEmptyCreditQty(line),
      actorId: input.actorId,
    });
  }
}

/**
 * POS Exchange (item 18): the customer hands over an empty cylinder at the
 * counter, so it joins the seller's empty stock once per sale line. A void
 * passes a negative quantity to take it back out.
 */
export async function creditPosExchangeEmptyPack(
  tx: DbTransaction,
  input: {
    ownerType: EmptyPackOwnerType;
    ownerId: string;
    saleItemId: number;
    variantId: number | null;
    quantity: number;
    actorId?: string | null;
    void?: boolean;
  },
) {
  if (input.quantity <= 0) return false;
  return moveEmptyPack(tx, {
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    variantId: input.variantId,
    actorId: input.actorId,
    movementType: "exchange_in",
    quantity: input.void ? -input.quantity : input.quantity,
    sourceKey: `pos-exchange${input.void ? "-void" : ""}:${input.saleItemId}`,
    notes: input.void
      ? "Empty cylinder given back: POS Exchange sale voided"
      : "Empty cylinder received through POS Exchange sale",
  });
}
