import {
  financePaymentAccount,
  invoice,
  order,
  payment,
  paymentAllocation,
  warehousePosPayment,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import { and, eq, type SQL, sql } from "drizzle-orm";
import { buyerSentPayment } from "../routers/helpers/buyer-payment-reference";
import { bookPaymentTakenBySeller } from "./order-purchase-accounting";
import { bookOrderPayment, bookPosDuePayment } from "./order-sale-accounting";
import { appendOrderPurchaseEvent } from "./purchase-history";
import {
  lockPaymentBillNo,
  nextPaymentBillNo,
  type OrderInvoiceDue,
  orderInvoiceDues,
  paymentDateTime,
} from "./supplier-order-pay";

/**
 * Customer Pay (client 2026-12-18): the seller records a payment a customer
 * made by hand, whether the customer is on the platform or not. It mirrors
 * supplier Pay: an online order's due invoices are the Reference, and the
 * payment goes into the same payment tables the buyer reads, so it shows on
 * the buyer's side too. A walk-in (POS) sale is its own single reference.
 * The payment is booked in the seller's Finance too (client 2026-12-23).
 */

export type CustomerPayScope = {
  actorId: string;
  ownerId: string;
  ownerType: "shop" | "warehouse";
};

/** Marks a payment the seller recorded, not one the buyer made in the app. */
export const SELLER_RECORDED_PROVIDER = "seller_manual";

const toMoney = (value: number) => Math.round(value * 100) / 100;

/** The seller's own orders: a retailer's consumer orders, a wholesaler's all. */
function sellerOrderCondition(scope: CustomerPayScope): SQL {
  return scope.ownerType === "shop"
    ? (and(eq(order.shopId, scope.ownerId), eq(order.orderType, "b2c")) as SQL)
    : eq(order.warehouseId, scope.ownerId);
}

function sellerSaleCondition(scope: CustomerPayScope): SQL {
  return scope.ownerType === "shop"
    ? eq(warehousePosSale.shopId, scope.ownerId)
    : eq(warehousePosSale.warehouseId, scope.ownerId);
}

async function findSellerOrder(tx: any, scope: CustomerPayScope, id: number) {
  const [found] = await tx
    .select()
    .from(order)
    .where(and(eq(order.id, id), sellerOrderCondition(scope)))
    .limit(1);
  if (!found) throw new Error("Order was not found");
  return found as typeof order.$inferSelect;
}

/**
 * An order's references: its invoices with a due. An order billed without
 * invoices (an older consumer order) is its own single reference.
 */
async function orderReferences(
  tx: any,
  found: typeof order.$inferSelect,
): Promise<{ invoices: OrderInvoiceDue[]; orderOnly: boolean }> {
  const invoices = (await orderInvoiceDues(tx, [found.id])).get(found.id);
  if (invoices && invoices.length > 0) return { invoices, orderOnly: false };
  return {
    orderOnly: true,
    invoices: [
      {
        id: found.id,
        number: found.orderNumber,
        date: found.createdAt,
        total: toMoney(Number(found.total)),
        due: toMoney(Number(found.dueAmount)),
      },
    ],
  };
}

/** What the customer Pay form lists for one order. */
export async function customerOrderPayOptions(
  tx: any,
  scope: CustomerPayScope,
  orderId: number,
) {
  const found = await findSellerOrder(tx, scope, orderId);
  const { invoices, orderOnly } = await orderReferences(tx, found);
  return { invoices, orderOnly };
}

async function findPaymentAccount(
  tx: any,
  scope: CustomerPayScope,
  id: number,
) {
  const account = await tx.query.financePaymentAccount.findFirst({
    where: and(
      eq(financePaymentAccount.id, id),
      eq(financePaymentAccount.ownerId, scope.ownerId),
      eq(financePaymentAccount.ownerType, scope.ownerType),
      eq(financePaymentAccount.isActive, true),
    ),
  });
  if (!account) throw new Error("Payment account was not found");
  return account as typeof financePaymentAccount.$inferSelect;
}

type PayInput = {
  amount: number;
  idempotencyKey: string;
  paymentAccountId: number;
  paymentDate?: string | null;
  paymentMethod: "cash" | "bank";
};

/**
 * Record a customer's payment on an online order. One invoice: any amount
 * up to its due. Several: each is paid in full, so the amount is their sum.
 * A payment the buyer sent in the app is this same money, so it is received
 * as that payment, with the buyer's own reference, and not added beside it.
 */
export async function payCustomerOrder(
  tx: any,
  scope: CustomerPayScope,
  input: PayInput & { orderId: number; invoiceIds: number[] },
) {
  const existing = await tx.query.payment.findFirst({
    where: eq(payment.idempotencyKey, input.idempotencyKey),
  });
  if (existing?.status === "completed") return existing;

  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`order-pay:${input.orderId}`}))`,
  );
  const found = await findSellerOrder(tx, scope, input.orderId);
  if (["cancelled", "returned"].includes(found.status)) {
    throw new Error("A cancelled or returned order cannot receive payments");
  }

  const { invoices, orderOnly } = await orderReferences(tx, found);
  const wanted = [...new Set(input.invoiceIds)];
  if (wanted.length === 0) throw new Error("Select at least one invoice");
  const selected = wanted.map((id) => invoices.find((item) => item.id === id));
  if (selected.some((item) => !item)) {
    throw new Error("An invoice does not belong to this order");
  }
  const picked = selected as OrderInvoiceDue[];
  const settled = picked.find((item) => item.due <= 0);
  if (settled) throw new Error(`${settled.number} has nothing due`);

  const totalDue = toMoney(picked.reduce((sum, item) => sum + item.due, 0));
  let amount = toMoney(input.amount);
  if (picked.length === 1) {
    if (amount <= 0) throw new Error("Amount must be greater than zero");
    if (amount > totalDue + 0.005) {
      throw new Error(
        `Amount exceeds ${picked[0]!.number}'s due of Tk${totalDue.toFixed(2)}`,
      );
    }
  } else {
    if (Math.abs(amount - totalDue) > 0.01) {
      throw new Error(
        `With several invoices the amount is their total due, Tk${totalDue.toFixed(2)}`,
      );
    }
    amount = totalDue;
  }
  const orderDue = toMoney(Number(found.dueAmount));
  if (amount > orderDue + 0.01) {
    throw new Error(
      `Amount exceeds the order's due of Tk${orderDue.toFixed(2)}`,
    );
  }

  await findPaymentAccount(tx, scope, input.paymentAccountId);
  const completedAt = paymentDateTime(input.paymentDate);
  // The buyer's bill sequence: the payment shows in their history too.
  await lockPaymentBillNo(tx, found.userId);
  const billNo = await nextPaymentBillNo(tx, found.userId);
  const reference = picked
    .map((item) => item.number)
    .join(", ")
    .slice(0, 180);

  const received = {
    amount: amount.toFixed(2),
    billNo,
    completedAt,
    idempotencyKey: input.idempotencyKey,
    paymentAccountId: input.paymentAccountId,
    paymentMethod: input.paymentMethod,
    purchasePurpose: "payable_settlement" as const,
    purchaseTiming: "after_receipt" as const,
    status: "completed" as const,
    verifiedAt: completedAt,
  };
  const sent = await buyerSentPayment(found.id, tx);
  const [created] = sent
    ? await tx
        .update(payment)
        .set(received)
        .where(and(eq(payment.id, sent.id), eq(payment.status, "pending")))
        .returning()
    : await tx
        .insert(payment)
        .values({
          ...received,
          orderId: found.id,
          paymentProvider: SELLER_RECORDED_PROVIDER,
          referenceNo: reference,
        })
        .returning();
  if (!created) throw new Error("Payment could not be recorded");

  const pieces = picked.map((item) => ({
    item,
    amount: picked.length === 1 ? amount : item.due,
  }));
  if (!orderOnly) {
    await tx.insert(paymentAllocation).values(
      pieces.map((piece) => ({
        paymentId: created.id,
        invoiceId: piece.item.id,
        amount: piece.amount.toFixed(2),
      })),
    );
    for (const piece of pieces) {
      const dueAfter = toMoney(Math.max(0, piece.item.due - piece.amount));
      await tx
        .update(invoice)
        .set({
          dueAmount: dueAfter.toFixed(2),
          paidAmount: toMoney(piece.item.total - dueAfter).toFixed(2),
          ...(dueAfter <= 0
            ? {
                paymentStatus: sql`case when ${invoice.paymentStatus} = 'unpaid' then 'collected'::invoice_payment_status else ${invoice.paymentStatus} end`,
              }
            : {}),
          updatedAt: completedAt,
        })
        .where(eq(invoice.id, piece.item.id));
    }
  }

  const paidAmount = toMoney(Number(found.paidAmount) + amount);
  const dueAmount = toMoney(Math.max(0, orderDue - amount));
  const paymentStatus = dueAmount <= 0 ? "paid" : "partial";
  await tx
    .update(order)
    .set({
      dueAmount: dueAmount.toFixed(2),
      paidAmount: paidAmount.toFixed(2),
      paymentStatus,
      updatedAt: new Date(),
    })
    .where(eq(order.id, found.id));

  await bookOrderPayment(tx, {
    source: { kind: "payment", id: created.id },
    order: found,
    amount,
    paidAt: completedAt,
    paymentAccountId: input.paymentAccountId,
    reference,
  });
  await bookPaymentTakenBySeller(tx, {
    source: { kind: "payment", id: created.id },
    order: found,
    amount,
    paidAt: completedAt,
    method: input.paymentMethod,
    reference,
  });

  // On a business buyer's purchase timeline, saying the supplier recorded it.
  if (found.orderType !== "b2b") return created;
  await appendOrderPurchaseEvent(tx, {
    actorId: scope.actorId,
    amount,
    category: "payment",
    description: `Payment ${billNo} recorded by the supplier for ${reference}`,
    eventType: "payment_completed",
    fromState: String(found.paymentStatus),
    idempotencyKey: `customer-pay:${created.id}:completed`,
    metadata: {
      billNo,
      dueAfter: dueAmount,
      invoices: orderOnly
        ? []
        : pieces.map((piece) => ({
            invoiceId: piece.item.id,
            amount: piece.amount,
          })),
      paymentMethod: input.paymentMethod,
      purpose: "payable_settlement",
      recordedBy: "seller",
    },
    occurredAt: completedAt,
    orderId: found.id,
    ownerId: found.userId,
    reference: billNo,
    toState: paymentStatus,
  });

  return created;
}

/** Record a payment on a walk-in (POS) sale's due. */
export async function payCustomerSale(
  tx: any,
  scope: CustomerPayScope,
  input: PayInput & { saleId: number },
) {
  const prior = await tx.query.warehousePosPayment.findFirst({
    where: eq(warehousePosPayment.idempotencyKey, input.idempotencyKey),
  });
  if (prior) return { id: prior.id, billNo: null as string | null };

  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`pos-sale-pay:${input.saleId}`}))`,
  );
  const [sale] = await tx
    .select()
    .from(warehousePosSale)
    .where(
      and(eq(warehousePosSale.id, input.saleId), sellerSaleCondition(scope)),
    )
    .limit(1);
  if (!sale) throw new Error("Sale was not found");
  if (sale.status !== "completed") {
    throw new Error("A cancelled sale cannot receive payments");
  }
  const due = toMoney(Number(sale.due));
  const amount = toMoney(input.amount);
  if (due <= 0) throw new Error(`${sale.invoiceNo} has nothing due`);
  if (amount <= 0) throw new Error("Amount must be greater than zero");
  if (amount > due + 0.005) {
    throw new Error(
      `Amount exceeds ${sale.invoiceNo}'s due of Tk${due.toFixed(2)}`,
    );
  }

  await findPaymentAccount(tx, scope, input.paymentAccountId);
  const paidAt = paymentDateTime(input.paymentDate);
  const [created] = await tx
    .insert(warehousePosPayment)
    .values({
      saleId: sale.id,
      entryType: "payment",
      idempotencyKey: input.idempotencyKey,
      paymentAccountId: input.paymentAccountId,
      paymentMethod: input.paymentMethod,
      amount: amount.toFixed(2),
      tenderedAmount: amount.toFixed(2),
      paidAt,
      createdById: scope.actorId,
    })
    .returning({ id: warehousePosPayment.id });
  await tx
    .update(warehousePosSale)
    .set({
      paid: toMoney(Number(sale.paid) + amount).toFixed(2),
      due: toMoney(Math.max(0, due - amount)).toFixed(2),
    })
    .where(eq(warehousePosSale.id, sale.id));
  if (scope.ownerType === "warehouse") {
    await bookPosDuePayment(tx, {
      amount,
      invoiceNo: sale.invoiceNo,
      paidAt,
      paymentAccountId: input.paymentAccountId,
      paymentId: created!.id,
      warehouseId: scope.ownerId,
    });
  }
  return { id: created!.id as number, billNo: null as string | null };
}
