import {
  financePaymentAccount,
  inventory,
  inventoryMovement,
  payment,
  purchase,
  purchaseEvent,
  purchaseItem,
  supplier,
} from "@bikalpo-project/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { giveEmptiesForSupplierBill } from "../routers/helpers/empty-pack-stock";
import { localDateStamp, localDateString } from "../utils/date";
import { billIdPrefix, formatBillId, maxBillSerial } from "./bill-id";
import {
  lockPaymentBillNo,
  nextPaymentBillNo,
  paymentDateTime,
} from "./supplier-order-pay";
import {
  type ManualPurchaseLine,
  verifyManualPurchaseInput,
} from "./manual-purchase-domain";
import { batchFieldErrors, cleanBatchFields } from "./batch-expiry";
import { postPurchaseJournal } from "./purchase-accounting";
import {
  appendManualPurchaseEvent,
  appendPurchaseInventoryMovement,
} from "./purchase-history";

export type ManualPurchaseItemInput = ManualPurchaseLine & {
  batchNo?: string | null;
  manufacturedCode?: string | null;
  expiryDate?: string | null;
  manufactureDate?: string | null;
};

export type ManualPurchaseInput = {
  attachmentName?: string | null;
  attachmentUrl?: string | null;
  discount?: number;
  entryMode: "exchange" | "new";
  idempotencyKey: string;
  items: ManualPurchaseItemInput[];
  note?: string | null;
  paidAmount?: number;
  paymentAccountId?: number | null;
  paymentMethod?: string | null;
  purchaseDate?: string | null;
  supplierId: number;
  supplierInvoiceNo?: string | null;
  /** Typed warehouse location or reference for the entry. */
  locationReference?: string | null;
  vatAmount?: number;
};

export type ManualPurchaseScope = {
  actorId: string;
  ownerId: string;
  ownerType: "shop" | "warehouse";
};

function manualPurchaseNumber(scope: ManualPurchaseScope, input: ManualPurchaseInput) {
  const owner = scope.ownerId.replace(/[^a-zA-Z0-9]/g, "").slice(-4);
  const token = input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, "").slice(-8);
  return `MP-${localDateStamp(new Date())}-${owner}-${token}`.toUpperCase();
}

/**
 * Bill number used when the seller leaves it blank: the client's
 * BL-YYMMDD-Serial (2026-12-04), after this seller's highest of the day.
 */
async function nextAutoBillNo(tx: any, scope: ManualPurchaseScope) {
  const prefix = billIdPrefix();
  const [row] = await tx
    .select({ serial: maxBillSerial(purchase.supplierInvoiceNo, prefix) })
    .from(purchase)
    .where(
      and(
        eq(purchase.warehouseId, scope.ownerId),
        eq(purchase.ownerType, scope.ownerType),
        sql`${purchase.supplierInvoiceNo} like ${`${prefix}%`}`,
      ),
    );
  return formatBillId(prefix, Number(row?.serial ?? 0) + 1);
}

export async function persistManualPurchaseDraft(
  tx: any,
  scope: ManualPurchaseScope,
  input: ManualPurchaseInput,
) {
  const existing = await tx.query.purchase.findFirst({
    where: and(
      eq(purchase.warehouseId, scope.ownerId),
      eq(purchase.ownerType, scope.ownerType),
      eq(purchase.idempotencyKey, input.idempotencyKey),
    ),
    with: { items: true },
  });
  if (existing && existing.status !== "draft") {
    return { created: false, purchase: existing };
  }

  const [supplierRecord, inventoryRows, paymentAccount] = await Promise.all([
    tx.query.supplier.findFirst({
      where: and(
        eq(supplier.id, input.supplierId),
        eq(supplier.addedBy, scope.ownerId),
        eq(supplier.status, "active"),
      ),
    }),
    input.items.length
      ? tx.query.inventory.findMany({
          where: and(
            eq(inventory.ownerId, scope.ownerId),
            eq(inventory.ownerType, scope.ownerType),
            inArray(
              inventory.id,
              input.items.map((item) => item.inventoryId),
            ),
          ),
          with: {
            variant: {
              with: { brand: true, product: true },
            },
          },
        })
      : [],
    input.paymentAccountId
      ? tx.query.financePaymentAccount.findFirst({
          where: and(
            eq(financePaymentAccount.id, input.paymentAccountId),
            eq(financePaymentAccount.ownerId, scope.ownerId),
            eq(financePaymentAccount.ownerType, scope.ownerType),
            eq(financePaymentAccount.isActive, true),
          ),
        })
      : null,
  ]);

  const verification = verifyManualPurchaseInput(input);
  const errors = [...verification.errors];
  if (!supplierRecord) errors.push("Supplier does not belong to this business");
  if (inventoryRows.length !== new Set(input.items.map((item) => item.inventoryId)).size) {
    errors.push("One or more product variants do not belong to this inventory");
  }
  if (input.paymentAccountId && !paymentAccount) {
    errors.push("Payment account does not belong to this business");
  }
  // Products with expiry tracking need a batch and expiry date per line.
  const inventoryForLine = new Map<number, any>(
    inventoryRows.map((row: any) => [row.id, row]),
  );
  for (const line of input.items) {
    const variant = inventoryForLine.get(line.inventoryId)?.variant;
    if (!variant) continue;
    errors.push(
      ...batchFieldErrors(line, {
        expiryEnabled: variant.product?.expiryEnabled === true,
        label: [variant.product?.name, variant.unitLabel]
          .filter(Boolean)
          .join(" "),
      }),
    );
  }

  const verificationStatus = errors.length === 0 ? "verified" : "on_hold";
  const supplierInvoiceNo =
    input.supplierInvoiceNo?.trim() ||
    existing?.supplierInvoiceNo ||
    (await nextAutoBillNo(tx, scope));
  const purchaseDate = input.purchaseDate || localDateString();
  const savedAt = new Date();
  const draftValues = {
    attachmentName: input.attachmentName ?? null,
    attachmentUrl: input.attachmentUrl ?? null,
    discount: verification.totals.discount.toFixed(2),
    dueAmount: verification.totals.total.toFixed(2),
    entryMode: input.entryMode,
    note: input.note ?? null,
    paidAmount: "0.00",
    paymentAccountId: paymentAccount?.id ?? null,
    paymentMethod: input.paymentMethod ?? null,
    paymentStatus: "unpaid" as const,
    paymentType: verification.totals.paidAmount > 0 ? "cash" as const : "credit" as const,
    purchaseDate,
    status: "draft" as const,
    subtotal: verification.totals.subtotal.toFixed(2),
    supplierId: input.supplierId,
    supplierInvoiceNo,
    locationReference: input.locationReference?.trim() || null,
    total: verification.totals.total.toFixed(2),
    transportCost: "0.00",
    updatedAt: savedAt,
    vatAmount: verification.totals.vatAmount.toFixed(2),
    verificationMessage: errors.join("; ") || null,
    verificationStatus,
  };
  let saved = existing;
  if (existing) {
    [saved] = await tx
      .update(purchase)
      .set(draftValues)
      .where(eq(purchase.id, existing.id))
      .returning();
    await tx.delete(purchaseItem).where(eq(purchaseItem.purchaseId, existing.id));
  } else {
    [saved] = await tx
      .insert(purchase)
      .values({
        ...draftValues,
        createdById: scope.actorId,
        idempotencyKey: input.idempotencyKey,
        ownerType: scope.ownerType,
        purchaseNumber: manualPurchaseNumber(scope, input),
        warehouseId: scope.ownerId,
      })
      .returning();
  }
  if (!saved) throw new Error("Failed to save manual purchase draft");

  const inventoryById = new Map<number, any>(
    inventoryRows.map((row: any) => [row.id, row]),
  );
  const itemValues = input.items.flatMap((line) => {
    const inventoryRow = inventoryById.get(line.inventoryId);
    if (!inventoryRow?.variant) return [];
    const variant = inventoryRow.variant;
    const batch = cleanBatchFields(line);
    return [{
      batchNo: batch.batchNo,
      manufacturedCode: batch.manufacturedCode,
      brandName: variant.brand?.name ?? null,
      exchangeQty: String(line.exchangeQty ?? 0),
      expiryDate: batch.expiryDate,
      manufactureDate: batch.manufactureDate,
      productName: variant.product?.name ?? "Product",
      purchaseId: saved.id,
      quantity: line.quantity.toFixed(2),
      quantityUnit: variant.orderUnit || variant.packType || "unit",
      receivedQty: "0.00",
      sizeLabel: variant.unitLabel ?? null,
      sku: variant.sku ?? null,
      totalCost: (line.quantity * line.unitCost).toFixed(2),
      unitCost: line.unitCost.toFixed(2),
      variantId: variant.id,
    }];
  });
  if (itemValues.length > 0) await tx.insert(purchaseItem).values(itemValues);

  if (!existing) {
    await appendManualPurchaseEvent(tx, {
      actorId: scope.actorId,
      category: "purchase",
      description: "Manual purchase draft created",
      eventType: "draft_created",
      idempotencyKey: `manual-purchase:${saved.id}:draft`,
      ownerId: scope.ownerId,
      purchaseId: saved.id,
      reference: saved.purchaseNumber,
      toState: "draft",
    });
  }
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    category: "purchase",
    description:
      verificationStatus === "verified"
        ? "Manual purchase verified"
        : errors.join("; "),
    eventType:
      verificationStatus === "verified"
        ? "verification_passed"
        : "verification_on_hold",
    idempotencyKey: existing
      ? `manual-purchase:${saved.id}:verification:${savedAt.getTime()}`
      : `manual-purchase:${saved.id}:verification`,
    metadata: { errors },
    ownerId: scope.ownerId,
    purchaseId: saved.id,
    reference: saved.purchaseNumber,
    toState: verificationStatus,
  });

  return {
    created: !existing,
    purchase: { ...saved, items: itemValues },
  };
}

export async function confirmManualPurchaseReceipt(
  tx: any,
  scope: ManualPurchaseScope,
  purchaseId: number,
) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${purchaseId})`);
  const purchaseRecord = await tx.query.purchase.findFirst({
    where: and(
      eq(purchase.id, purchaseId),
      eq(purchase.warehouseId, scope.ownerId),
      eq(purchase.ownerType, scope.ownerType),
    ),
    with: { items: true },
  });
  if (!purchaseRecord) throw new Error("Manual purchase was not found");
  if (purchaseRecord.status === "received") return purchaseRecord;
  if (purchaseRecord.status !== "draft") {
    throw new Error("Only a draft manual purchase can be confirmed");
  }
  if (purchaseRecord.verificationStatus !== "verified") {
    throw new Error(
      purchaseRecord.verificationMessage || "Manual purchase is on hold",
    );
  }
  if (purchaseRecord.items.length === 0) {
    throw new Error("Manual purchase has no verified items");
  }

  const variantIds = purchaseRecord.items
    .map((item: any) => item.variantId)
    .filter((id: number | null): id is number => Boolean(id));
  const inventoryRows = await tx.query.inventory.findMany({
    where: and(
      eq(inventory.ownerId, scope.ownerId),
      eq(inventory.ownerType, scope.ownerType),
      inArray(inventory.variantId, variantIds),
    ),
  });
  const inventoryByVariant = new Map<number, any>(
    inventoryRows.map((row: any) => [row.variantId, row]),
  );
  if (inventoryByVariant.size !== new Set(variantIds).size) {
    throw new Error("A purchase item is no longer available in this inventory");
  }

  const receivedAt = new Date();
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    category: "purchase",
    description: "Manual purchase accepted",
    eventType: "accepted",
    fromState: "draft",
    idempotencyKey: `manual-purchase:${purchaseId}:accepted`,
    ownerId: scope.ownerId,
    purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "accepted",
  });

  for (const item of purchaseRecord.items) {
    if (!item.variantId) continue;
    const inventoryRow = inventoryByVariant.get(item.variantId);
    if (!inventoryRow) continue;
    const quantity = Number(item.quantity);
    const quantityBefore = Number(inventoryRow.availableQty);
    const quantityAfter = quantityBefore + quantity;

    await tx
      .update(inventory)
      .set({ availableQty: quantityAfter.toFixed(4), updatedAt: receivedAt })
      .where(eq(inventory.id, inventoryRow.id));
    // Two batches of one size on a bill: the next line adds to this total.
    inventoryRow.availableQty = quantityAfter.toFixed(4);
    await tx
      .update(purchaseItem)
      .set({ receivedQty: item.quantity, updatedAt: receivedAt })
      .where(eq(purchaseItem.id, item.id));
    await giveEmptiesForSupplierBill(tx, {
      actorId: scope.actorId,
      ownerId: scope.ownerId,
      ownerType: scope.ownerType,
      purchaseItemId: item.id,
      quantity: Number(item.exchangeQty),
      variantId: item.variantId,
    });
    await appendPurchaseInventoryMovement(tx, {
      createdById: scope.actorId,
      idempotencyKey: `manual-purchase:${purchaseId}:item:${item.id}:receipt`,
      ownerId: scope.ownerId,
      ownerType: scope.ownerType,
      purchaseId,
      purchaseItemId: item.id,
      quantity,
      quantityAfter,
      reason: "purchase_receipt",
      reference: purchaseRecord.purchaseNumber,
      totalCost: Number(item.totalCost),
      unit: item.quantityUnit,
      unitCost: Number(item.unitCost),
      variantId: item.variantId,
      batchNo: item.batchNo,
      manufacturedCode: item.manufacturedCode,
      manufactureDate: item.manufactureDate,
      expiryDate: item.expiryDate,
    });
  }

  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    category: "inventory",
    description: "All manual purchase items received into inventory",
    eventType: "inventory_recognized",
    fromState: "accepted",
    idempotencyKey: `manual-purchase:${purchaseId}:inventory`,
    metadata: {
      itemCount: purchaseRecord.items.length,
      receivedAt: receivedAt.toISOString(),
    },
    ownerId: scope.ownerId,
    purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "received",
  });
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    category: "purchase",
    description: "Manual purchase received",
    eventType: "received",
    fromState: "accepted",
    idempotencyKey: `manual-purchase:${purchaseId}:received`,
    ownerId: scope.ownerId,
    purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "received",
  });

  await postPurchaseJournal(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    idempotencyKey: `manual-purchase:${purchaseId}:receipt-journal`,
    memo: `Inventory received for ${purchaseRecord.purchaseNumber}`,
    ownerId: scope.ownerId,
    ownerType: scope.ownerType,
    sourceId: String(purchaseId),
    sourceType: "purchase",
    transactionDate: purchaseRecord.purchaseDate || localDateString(receivedAt),
    transactionType: "purchase_receipt",
  });
  await tx
    .update(supplier)
    .set({
      currentPayable: sql`${supplier.currentPayable}::numeric + ${Number(purchaseRecord.total)}`,
      updatedAt: receivedAt,
    })
    .where(eq(supplier.id, purchaseRecord.supplierId));
  const advancePayments = await tx.query.payment.findMany({
    where: and(
      eq(payment.purchaseId, purchaseId),
      eq(payment.purchasePurpose, "supplier_advance"),
      eq(payment.status, "completed"),
    ),
  });
  const advanceApplied = Math.min(
    Number(purchaseRecord.total),
    advancePayments.reduce(
      (sum: number, row: any) =>
        sum + Math.max(0, Number(row.amount) - Number(row.refundedAmount)),
      0,
    ),
  );
  if (advanceApplied > 0) {
    await postPurchaseJournal(tx, {
      actorId: scope.actorId,
      amount: advanceApplied,
      idempotencyKey: `manual-purchase:${purchaseId}:advance-applied-journal`,
      memo: `Supplier advance applied to ${purchaseRecord.purchaseNumber}`,
      ownerId: scope.ownerId,
      ownerType: scope.ownerType,
      sourceId: String(purchaseId),
      sourceType: "purchase_event",
      transactionDate: purchaseRecord.purchaseDate || localDateString(receivedAt),
      transactionType: "supplier_advance_applied",
    });
    await tx
      .update(supplier)
      .set({
        currentPayable: sql`greatest(0, ${supplier.currentPayable}::numeric - ${advanceApplied})`,
        updatedAt: receivedAt,
      })
      .where(eq(supplier.id, purchaseRecord.supplierId));
    await appendManualPurchaseEvent(tx, {
      actorId: scope.actorId,
      amount: advanceApplied,
      category: "accounting",
      description: "Supplier advance applied against Accounts Payable",
      eventType: "advance_applied",
      idempotencyKey: `manual-purchase:${purchaseId}:advance-applied`,
      ownerId: scope.ownerId,
      purchaseId,
      reference: purchaseRecord.purchaseNumber,
      toState: "applied",
    });
  }
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    category: "accounting",
    description: "Inventory debited and Accounts Payable credited",
    eventType: "payable_created",
    idempotencyKey: `manual-purchase:${purchaseId}:payable`,
    ownerId: scope.ownerId,
    purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "posted",
  });
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    category: "accounting",
    description: "Manual purchase receipt journal posted",
    eventType: "accounting_posted",
    idempotencyKey: `manual-purchase:${purchaseId}:accounting`,
    metadata: {
      credit: "Accounts Payable",
      debit: "Inventory",
      profitAndLossImpact: 0,
    },
    ownerId: scope.ownerId,
    purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "posted",
  });

  const [updated] = await tx
    .update(purchase)
    .set({
      acceptedAt: receivedAt,
      receivedAt,
      status: "received",
      updatedAt: receivedAt,
    })
    .where(eq(purchase.id, purchaseId))
    .returning();
  return updated!;
}

export async function recordManualPurchasePayment(
  tx: any,
  scope: ManualPurchaseScope,
  input: {
    amount: number;
    idempotencyKey: string;
    paymentAccountId: number;
    paymentMethod: string;
    /** YYYY-MM-DD from the Pay form (client 2026-12-17); today when absent. */
    paymentDate?: string | null;
    purchaseId: number;
    referenceNo?: string | null;
    transactionId?: string | null;
  },
) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Payment amount must be greater than zero");
  }
  const existingPayment = await tx.query.payment.findFirst({
    where: eq(payment.idempotencyKey, input.idempotencyKey),
  });
  if (existingPayment?.status === "completed") return existingPayment;

  await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.purchaseId})`);
  const purchaseRecord = await tx.query.purchase.findFirst({
    where: and(
      eq(purchase.id, input.purchaseId),
      eq(purchase.warehouseId, scope.ownerId),
      eq(purchase.ownerType, scope.ownerType),
    ),
  });
  if (!purchaseRecord) throw new Error("Manual purchase was not found");
  if (purchaseRecord.status === "cancelled") {
    throw new Error("A cancelled purchase cannot receive payments");
  }
  const currentPaid = Number(purchaseRecord.paidAmount);
  const total = Number(purchaseRecord.total);
  const outstanding = Math.max(0, total - currentPaid);
  if (input.amount > outstanding + 0.001) {
    throw new Error(
      `Payment exceeds the outstanding amount of Tk${outstanding.toFixed(2)}`,
    );
  }

  const account = await tx.query.financePaymentAccount.findFirst({
    where: and(
      eq(financePaymentAccount.id, input.paymentAccountId),
      eq(financePaymentAccount.ownerId, scope.ownerId),
      eq(financePaymentAccount.ownerType, scope.ownerType),
      eq(financePaymentAccount.isActive, true),
    ),
  });
  if (!account) throw new Error("Payment account was not found");

  const completedAt = paymentDateTime(input.paymentDate);
  // Every supplier payment gets a bill number (client 2026-12-17).
  await lockPaymentBillNo(tx, scope.ownerId);
  const billNo = await nextPaymentBillNo(tx, scope.ownerId);
  const isAdvance = purchaseRecord.status === "draft";
  const paidAmount = Math.min(total, currentPaid + input.amount);
  const dueAmount = Math.max(0, total - paidAmount);
  const paymentStatus = dueAmount <= 0 ? "paid" : "partial";
  const [created] = await tx
    .insert(payment)
    .values({
      amount: input.amount.toFixed(2),
      billNo,
      completedAt,
      idempotencyKey: input.idempotencyKey,
      orderId: null,
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      paymentProvider: "manual",
      purchaseId: input.purchaseId,
      purchasePurpose: isAdvance ? "supplier_advance" : "payable_settlement",
      purchaseTiming: isAdvance ? "before_receipt" : "after_receipt",
      referenceNo: input.referenceNo ?? purchaseRecord.supplierInvoiceNo,
      status: "completed",
      transactionId: input.transactionId ?? null,
      verifiedAt: completedAt,
    })
    .returning();
  if (!created) throw new Error("Failed to record manual purchase payment");

  await postPurchaseJournal(tx, {
    actorId: scope.actorId,
    amount: input.amount,
    idempotencyKey: `manual-purchase-payment:${created.id}:journal`,
    memo: `${isAdvance ? "Supplier advance" : "Purchase payment"} for ${purchaseRecord.purchaseNumber}`,
    ownerId: scope.ownerId,
    ownerType: scope.ownerType,
    paymentAccountId: input.paymentAccountId,
    sourceId: String(created.id),
    sourceType: "payment",
    transactionDate: localDateString(completedAt),
    transactionType: isAdvance
      ? "supplier_advance_payment"
      : "supplier_payment",
  });

  if (!isAdvance) {
    await tx
      .update(supplier)
      .set({
        currentPayable: sql`greatest(0, ${supplier.currentPayable}::numeric - ${input.amount})`,
        updatedAt: new Date(),
      })
      .where(eq(supplier.id, purchaseRecord.supplierId));
  }
  await tx
    .update(purchase)
    .set({
      dueAmount: dueAmount.toFixed(2),
      paidAmount: paidAmount.toFixed(2),
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      paymentType: dueAmount <= 0 ? "cash" : "credit",
      updatedAt: new Date(),
    })
    .where(eq(purchase.id, input.purchaseId));

  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: input.amount,
    category: "payment",
    description: isAdvance
      ? "Supplier advance payment completed"
      : "Purchase due payment completed",
    eventType: "payment_completed",
    fromState: currentPaid <= 0 ? "unpaid" : "partial",
    idempotencyKey: `manual-purchase-payment:${created.id}:completed`,
    metadata: {
      dueAmount,
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      purpose: created.purchasePurpose,
    },
    ownerId: scope.ownerId,
    purchaseId: input.purchaseId,
    reference: input.referenceNo ?? purchaseRecord.purchaseNumber,
    toState: paymentStatus,
  });
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: input.amount,
    category: "accounting",
    description: isAdvance
      ? "Supplier Advance debited and Cash/Bank credited"
      : "Accounts Payable debited and Cash/Bank credited",
    eventType: isAdvance ? "advance_recorded" : "payment_settled",
    idempotencyKey: `manual-purchase-payment:${created.id}:accounting`,
    ownerId: scope.ownerId,
    purchaseId: input.purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "posted",
  });

  return created;
}

export async function cancelManualPurchase(
  tx: any,
  scope: ManualPurchaseScope,
  input: { purchaseId: number; reason?: string | null },
) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.purchaseId})`);
  const purchaseRecord = await tx.query.purchase.findFirst({
    where: and(
      eq(purchase.id, input.purchaseId),
      eq(purchase.warehouseId, scope.ownerId),
      eq(purchase.ownerType, scope.ownerType),
    ),
    with: { items: true },
  });
  if (!purchaseRecord) throw new Error("Manual purchase was not found");
  if (purchaseRecord.status === "cancelled") return purchaseRecord;

  const cancelledAt = new Date();
  if (purchaseRecord.status === "received") {
    const receiptMovements = await tx.query.inventoryMovement.findMany({
      where: and(
        eq(inventoryMovement.purchaseId, input.purchaseId),
        eq(inventoryMovement.ownerId, scope.ownerId),
        eq(inventoryMovement.reason, "purchase_receipt"),
      ),
    });
    for (const movement of receiptMovements) {
      const inventoryRow = await tx.query.inventory.findFirst({
        where: and(
          eq(inventory.ownerId, scope.ownerId),
          eq(inventory.ownerType, scope.ownerType),
          eq(inventory.variantId, movement.variantId),
        ),
      });
      if (!inventoryRow) throw new Error("Received inventory no longer exists");
      const quantityBefore = Number(inventoryRow.availableQty);
      const quantity = Number(movement.quantity);
      if (quantityBefore + 0.0001 < quantity) {
        throw new Error(
          "Purchase cannot be cancelled because some received stock was already used",
        );
      }
      const quantityAfter = quantityBefore - quantity;
      await tx
        .update(inventory)
        .set({ availableQty: quantityAfter.toFixed(4), updatedAt: cancelledAt })
        .where(eq(inventory.id, inventoryRow.id));
      await appendPurchaseInventoryMovement(tx, {
        createdById: scope.actorId,
        idempotencyKey: `manual-purchase:${input.purchaseId}:movement:${movement.id}:reversal`,
        ownerId: scope.ownerId,
        ownerType: scope.ownerType,
        purchaseId: input.purchaseId,
        purchaseItemId: movement.purchaseItemId,
        quantity,
        quantityAfter,
        reason: "purchase_reversal",
        reference: purchaseRecord.purchaseNumber,
        reversesMovementId: movement.id,
        totalCost: Number(movement.totalCost ?? 0),
        unit: movement.unit,
        unitCost: Number(movement.unitCost ?? 0),
        variantId: movement.variantId,
      });
    }

    for (const item of purchaseRecord.items) {
      if (!item.variantId) continue;
      await giveEmptiesForSupplierBill(tx, {
        actorId: scope.actorId,
        cancelled: true,
        ownerId: scope.ownerId,
        ownerType: scope.ownerType,
        purchaseItemId: item.id,
        quantity: Number(item.exchangeQty),
        variantId: item.variantId,
      });
    }

    const dueAmount = Number(purchaseRecord.dueAmount);
    const paidAmount = Number(purchaseRecord.paidAmount);
    if (dueAmount > 0) {
      await postPurchaseJournal(tx, {
        actorId: scope.actorId,
        amount: dueAmount,
        idempotencyKey: `manual-purchase:${input.purchaseId}:cancel-due`,
        memo: `Unpaid purchase cancelled: ${purchaseRecord.purchaseNumber}`,
        ownerId: scope.ownerId,
        ownerType: scope.ownerType,
        sourceId: String(input.purchaseId),
        sourceType: "purchase_return",
        transactionDate: localDateString(cancelledAt),
        transactionType: "purchase_return_due",
      });
      await tx
        .update(supplier)
        .set({
          currentPayable: sql`greatest(0, ${supplier.currentPayable}::numeric - ${dueAmount})`,
          updatedAt: cancelledAt,
        })
        .where(eq(supplier.id, purchaseRecord.supplierId));
    }
    if (paidAmount > 0) {
      await postPurchaseJournal(tx, {
        actorId: scope.actorId,
        amount: paidAmount,
        idempotencyKey: `manual-purchase:${input.purchaseId}:cancel-paid`,
        memo: `Paid purchase returned: ${purchaseRecord.purchaseNumber}`,
        ownerId: scope.ownerId,
        ownerType: scope.ownerType,
        sourceId: String(input.purchaseId),
        sourceType: "purchase_return",
        transactionDate: localDateString(cancelledAt),
        transactionType: "purchase_return_paid",
      });
    }
    await appendManualPurchaseEvent(tx, {
      actorId: scope.actorId,
      amount: Number(purchaseRecord.total),
      category: "inventory",
      description: "Received inventory reversed after purchase cancellation",
      eventType: "return_processed",
      idempotencyKey: `manual-purchase:${input.purchaseId}:return`,
      ownerId: scope.ownerId,
      purchaseId: input.purchaseId,
      reference: purchaseRecord.purchaseNumber,
      toState: "reversed",
    });
  }

  const [cancelled] = await tx
    .update(purchase)
    .set({
      cancelledAt,
      paymentStatus:
        Number(purchaseRecord.paidAmount) > 0 ? "refund_pending" : "unpaid",
      status: "cancelled",
      updatedAt: cancelledAt,
    })
    .where(eq(purchase.id, input.purchaseId))
    .returning();
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: Number(purchaseRecord.total),
    category: "purchase",
    description: input.reason || "Manual purchase cancelled",
    eventType: "cancelled",
    fromState: purchaseRecord.status,
    idempotencyKey: `manual-purchase:${input.purchaseId}:cancelled`,
    ownerId: scope.ownerId,
    purchaseId: input.purchaseId,
    reference: purchaseRecord.purchaseNumber,
    toState: "cancelled",
  });
  return cancelled!;
}

export async function advanceManualPurchaseRefund(
  tx: any,
  scope: ManualPurchaseScope,
  input: {
    action: "approve" | "complete" | "process" | "request" | "verify";
    amount?: number;
    idempotencyKey?: string;
    paymentAccountId?: number;
    paymentId: number;
    reason?: string | null;
    referenceNo?: string | null;
  },
) {
  const paid = await tx.query.payment.findFirst({
    where: eq(payment.id, input.paymentId),
    with: { purchase: true },
  });
  if (
    !paid ||
    !paid.purchase ||
    paid.purchase.warehouseId !== scope.ownerId ||
    paid.purchase.ownerType !== scope.ownerType
  ) {
    throw new Error("Manual purchase payment was not found");
  }
  if (paid.purchase.status !== "cancelled") {
    throw new Error("Cancel the purchase before processing a refund");
  }

  const eventTypeByAction = {
    approve: "refund_approved",
    process: "refund_processed",
    request: "refund_requested",
    verify: "refund_verified",
  } as const;
  const prerequisiteByAction = {
    approve: "refund_verified",
    process: "refund_approved",
    verify: "refund_requested",
  } as const;

  if (input.action !== "complete") {
    if (!['completed', 'partially_refunded', 'refund_pending'].includes(paid.status)) {
      throw new Error("Only completed payments can be refunded");
    }
    const prerequisite = prerequisiteByAction[
      input.action as keyof typeof prerequisiteByAction
    ];
    if (prerequisite) {
      const prior = await tx.query.purchaseEvent.findFirst({
        where: and(
          eq(purchaseEvent.purchaseId, paid.purchaseId!),
          eq(purchaseEvent.eventType, prerequisite),
          eq(purchaseEvent.ownerId, scope.ownerId),
        ),
      });
      if (!prior) throw new Error(`Refund must be ${prerequisite.replace("refund_", "")} first`);
    }
    if (input.action === "request") {
      await tx
        .update(payment)
        .set({ status: "refund_pending", updatedAt: new Date() })
        .where(eq(payment.id, paid.id));
      await tx
        .update(purchase)
        .set({ paymentStatus: "refund_pending", updatedAt: new Date() })
        .where(eq(purchase.id, paid.purchaseId!));
    }
    const eventType = eventTypeByAction[input.action];
    await appendManualPurchaseEvent(tx, {
      actorId: scope.actorId,
      amount: Number(paid.amount) - Number(paid.refundedAmount),
      category: "payment",
      description:
        input.action === "request"
          ? input.reason || "Manual purchase refund requested"
          : `Manual purchase refund ${input.action}d`,
      eventType,
      fromState: input.action === "request" ? paid.status : prerequisite,
      idempotencyKey: `manual-payment:${paid.id}:${eventType}`,
      ownerId: scope.ownerId,
      purchaseId: paid.purchaseId!,
      reference: paid.referenceNo ?? paid.purchase.purchaseNumber,
      toState: eventType,
    });
    return { status: eventType };
  }

  const processed = await tx.query.purchaseEvent.findFirst({
    where: and(
      eq(purchaseEvent.purchaseId, paid.purchaseId!),
      eq(purchaseEvent.eventType, "refund_processed"),
      eq(purchaseEvent.ownerId, scope.ownerId),
    ),
  });
  if (!processed) throw new Error("Process the refund before completion");
  if (!input.amount || !input.paymentAccountId || !input.idempotencyKey) {
    throw new Error("Refund amount, account, and idempotency key are required");
  }
  const refundable = Number(paid.amount) - Number(paid.refundedAmount);
  if (input.amount > refundable + 0.001) {
    throw new Error(`Refund exceeds Tk${refundable.toFixed(2)}`);
  }
  const completedAt = new Date();
  const [refund] = await tx
    .insert(payment)
    .values({
      amount: input.amount.toFixed(2),
      completedAt,
      entryType: "refund",
      idempotencyKey: input.idempotencyKey,
      orderId: null,
      paymentAccountId: input.paymentAccountId,
      paymentMethod: paid.paymentMethod,
      paymentProvider: paid.paymentProvider,
      purchaseId: paid.purchaseId,
      purchasePurpose: paid.purchasePurpose,
      purchaseTiming: paid.purchaseTiming,
      referenceNo: input.referenceNo ?? paid.referenceNo,
      relatedPaymentId: paid.id,
      status: "completed",
      verifiedAt: completedAt,
    })
    .returning();
  if (!refund) throw new Error("Failed to complete refund");
  await postPurchaseJournal(tx, {
    actorId: scope.actorId,
    amount: input.amount,
    idempotencyKey: `manual-purchase-refund:${refund.id}:journal`,
    memo: `Refund received for ${paid.purchase.purchaseNumber}`,
    ownerId: scope.ownerId,
    ownerType: scope.ownerType,
    paymentAccountId: input.paymentAccountId,
    sourceId: String(refund.id),
    sourceType: "payment",
    transactionDate: localDateString(completedAt),
    transactionType:
      paid.purchasePurpose === "supplier_advance"
        ? "supplier_advance_refunded"
        : "supplier_refund_received",
  });
  const refundedAmount = Number(paid.refundedAmount) + input.amount;
  const fullyRefunded = refundedAmount >= Number(paid.amount) - 0.001;
  await tx
    .update(payment)
    .set({
      refundedAmount: refundedAmount.toFixed(2),
      status: fullyRefunded ? "refunded" : "partially_refunded",
      updatedAt: completedAt,
    })
    .where(eq(payment.id, paid.id));
  await tx
    .update(purchase)
    .set({
      paymentStatus: fullyRefunded ? "refunded" : "partially_refunded",
      updatedAt: completedAt,
    })
    .where(eq(purchase.id, paid.purchaseId!));
  await appendManualPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount: input.amount,
    category: "payment",
    description: "Manual purchase refund completed",
    eventType: "refund_completed",
    fromState: "refund_processed",
    idempotencyKey: `manual-payment:${paid.id}:refund:${refund.id}:completed`,
    ownerId: scope.ownerId,
    purchaseId: paid.purchaseId!,
    reference: input.referenceNo ?? paid.purchase.purchaseNumber,
    toState: fullyRefunded ? "refunded" : "partially_refunded",
  });
  return { refundId: refund.id, status: fullyRefunded ? "refunded" : "partially_refunded" };
}
