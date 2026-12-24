import { randomUUID } from "node:crypto";
import {
  financialLedger,
  payment,
  purchase,
  supplier,
} from "@bikalpo-project/db/schema";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { localDateString } from "../utils/date";
import { recordManualPurchasePayment } from "./manual-purchase";
import { moneyAccountMethod } from "./order-sale-accounting";
import { resolveMoneyAccount } from "./owner-finance-accounts";
import { postPurchaseJournal } from "./purchase-accounting";

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Pays a supplier the owner added by hand, from the Payable page. The money
 * settles the bills with a due, oldest first, exactly as paying each bill on
 * the supplier's page does. What no bill carries (a quick purchase or a
 * recorded bill) comes off the supplier's due by itself.
 */
export async function payManualSupplier(
  tx: any,
  input: {
    actorId: string;
    amount: number;
    ownerId: string;
    ownerType: "shop" | "warehouse";
    paymentAccountId?: number | null;
    paymentMethod: "bank" | "cash" | "mobile_banking";
    purchaseId?: number;
    referenceNo?: string | null;
    supplierId: number;
  },
) {
  const { ownerId, ownerType } = input;
  const amount = round(input.amount);
  // Locked, so two payments at once can't pay the same due.
  const [row] = await tx
    .select()
    .from(supplier)
    .where(
      and(eq(supplier.id, input.supplierId), eq(supplier.addedBy, ownerId)),
    )
    .for("update");
  if (!row) throw new Error("Supplier not found");
  const payable = round(Number(row.currentPayable));
  if (amount > payable) {
    throw new Error(
      `৳${amount} is more than the ৳${payable} you owe ${row.name}`,
    );
  }

  const account = await resolveMoneyAccount(tx, {
    method: moneyAccountMethod(input.paymentMethod),
    ownerId,
    ownerType,
    paymentAccountId: input.paymentAccountId,
  });
  const bills = await tx.query.purchase.findMany({
    where: and(
      eq(purchase.supplierId, row.id),
      eq(purchase.warehouseId, ownerId),
      eq(purchase.ownerType, ownerType),
      eq(purchase.status, "received"),
      gt(purchase.dueAmount, "0"),
      input.purchaseId ? eq(purchase.id, input.purchaseId) : undefined,
    ),
    orderBy: [asc(purchase.purchaseDate), asc(purchase.id)],
    columns: { dueAmount: true, id: true },
  });

  let left = amount;
  for (const bill of bills) {
    if (left <= 0) break;
    const part = round(Math.min(left, Number(bill.dueAmount)));
    await recordManualPurchasePayment(
      tx,
      { actorId: input.actorId, ownerId, ownerType },
      {
        amount: part,
        idempotencyKey: `payable-page:${randomUUID()}`,
        paymentAccountId: account.id,
        paymentMethod: input.paymentMethod,
        purchaseId: bill.id,
        referenceNo: input.referenceNo,
      },
    );
    left = round(left - part);
  }

  if (left > 0) {
    await postPurchaseJournal(tx, {
      actorId: input.actorId,
      amount: left,
      idempotencyKey: `payable-page:${randomUUID()}`,
      memo: [
        "Supplier payment",
        `Supplier: ${row.name}`,
        input.referenceNo?.trim()
          ? `Reference: ${input.referenceNo.trim()}`
          : null,
      ]
        .filter(Boolean)
        .join(" | "),
      ownerId,
      ownerType,
      paymentAccountId: account.id,
      sourceId: `supplier:${row.id}`,
      sourceType: "payment",
      transactionDate: localDateString(),
      transactionType: "supplier_payment",
    });
    // For the Daybook and the payment history; the journal moved the money.
    await tx.insert(financialLedger).values({
      amount: left.toFixed(2),
      description: `Supplier payment: ${row.name} (${account.name})`,
      direction: "debit",
      entryType: "supplier_payment",
      ownerId,
      ownerType,
      referenceId: row.id,
      referenceType: "supplier_payment",
    });
    await tx
      .update(supplier)
      .set({
        currentPayable: sql`${supplier.currentPayable}::numeric - ${left}`,
        updatedAt: new Date(),
      })
      .where(eq(supplier.id, row.id));
  }

  return {
    accountName: account.name as string,
    newPayable: round(payable - amount),
    supplierName: row.name as string,
  };
}

/** Every payment to such a supplier, from any page, newest first. */
export async function listManualSupplierPayments(
  client: any,
  input: { ownerId: string; supplierId: number },
) {
  const [paid, older] = await Promise.all([
    client
      .select({
        amount: payment.amount,
        at: payment.completedAt,
        billNo: payment.billNo,
        createdAt: payment.createdAt,
        id: payment.id,
        purchaseNumber: purchase.purchaseNumber,
      })
      .from(payment)
      .innerJoin(purchase, eq(payment.purchaseId, purchase.id))
      .where(
        and(
          eq(purchase.supplierId, input.supplierId),
          eq(purchase.warehouseId, input.ownerId),
          eq(payment.status, "completed"),
          eq(payment.entryType, "payment"),
        ),
      ),
    // What no bill carried, and every Payable payment before 2026-12-24.
    client.query.financialLedger.findMany({
      where: and(
        eq(financialLedger.ownerId, input.ownerId),
        eq(financialLedger.referenceType, "supplier_payment"),
        eq(financialLedger.referenceId, input.supplierId),
      ),
    }),
  ]);
  type Entry = {
    amount: string;
    createdAt: Date;
    description: string;
    id: string;
  };
  const entries: Entry[] = [
    ...paid.map((row: any) => ({
      amount: row.amount,
      createdAt: row.at ?? row.createdAt,
      description: [`Payment for ${row.purchaseNumber}`, row.billNo]
        .filter(Boolean)
        .join(" · "),
      id: `payment-${row.id}`,
    })),
    ...older.map((row: any) => ({
      amount: row.amount,
      createdAt: row.createdAt,
      description: row.description ?? "Supplier payment",
      id: `ledger-${row.id}`,
    })),
  ];
  return entries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
