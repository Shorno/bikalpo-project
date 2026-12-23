/**
 * More local test records, after dev-seed-local.ts and
 * dev-seed-synthetic-wholesalers.ts: returns, estimates, one wholesaler buying
 * from another, part payments, charges and edited quantities.
 *
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-local-records.ts
 *
 * Everything goes through the app's own procedures. Only runs on this PC, and
 * only once (it stops when an estimate exists).
 */
import { randomUUID } from "node:crypto";
import { db } from "@bikalpo-project/db";
import {
  invoice,
  order,
  orderItem,
  orderReturn,
  user,
} from "@bikalpo-project/db/schema";
import { createRouterClient } from "@orpc/server";
import { and, desc, eq } from "drizzle-orm";
import type { Context } from "../context";
import { appRouter } from "../routers/index";

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const { hostname } = new URL(process.env.DATABASE_URL ?? "postgres://missing");
if (!["127.0.0.1", "localhost"].includes(hostname)) {
  throw new Error("This seed only runs on a database on this PC.");
}
if (await db.query.estimate.findFirst({ columns: { id: true } })) {
  throw new Error("These records were already added.");
}

async function signedIn(phoneNumber: string) {
  const row = await db.query.user.findFirst({
    where: eq(user.phoneNumber, phoneNumber),
  });
  if (!row) throw new Error(`No user with ${phoneNumber}`);
  const session = {
    user: row,
    session: {
      id: "seed",
      userId: row.id,
      token: "seed",
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  } as unknown as Context["session"];
  const api = createRouterClient(appRouter, {
    context: {
      session,
      realtime: { emitToShop: () => undefined, emitToOrder: () => undefined },
    },
  });
  return { api, id: row.id, row };
}

/** One failed step says so and the rest still runs. */
async function step<T>(name: string, run: () => Promise<T>) {
  try {
    const result = await run();
    console.log(`- ${name}`);
    return result;
  } catch (error) {
    console.log(`! ${name}: ${(error as Error).message}`);
    return null;
  }
}

const seller = await signedIn("+8801716399471");
const retailer = await signedIn("+8801841151827");
/** Another wholesaler, who buys from the first. */
const buyer = await signedIn("+8801700001101");

const cashOf = async (ownerId: string) => {
  const row = await db.query.financePaymentAccount.findFirst({
    where: (t, { and: all, eq: is }) => all(is(t.ownerId, ownerId), is(t.type, "cash")),
  });
  if (!row) throw new Error("No cash account");
  return row.id;
};
const invoiceOf = async (orderId: number) => {
  const row = await db.query.invoice.findFirst({
    where: eq(invoice.orderId, orderId),
    orderBy: desc(invoice.id),
  });
  if (!row) throw new Error(`Order ${orderId} has no invoice`);
  return row;
};
const itemsOf = (orderId: number) =>
  db.query.orderItem.findMany({
    where: eq(orderItem.orderId, orderId),
    orderBy: orderItem.id,
  });
const latestOrder = async (userId: string) =>
  (await db.query.order.findFirst({
    where: eq(order.userId, userId),
    orderBy: desc(order.id),
  }))!;
const byNumber = async (suffix: string) => {
  const rows = await db.query.order.findMany({ where: eq(order.userId, retailer.id) });
  const row = rows.find((item) => item.orderNumber.endsWith(suffix));
  if (!row) throw new Error(`No order ${suffix}`);
  return row.id;
};

const ship = {
  shippingName: "Mirpur Bazar Store",
  shippingPhone: "01841151827",
  shippingAddress: "House 4, Road 2, Section 10, Mirpur, Dhaka",
  shippingCity: "Dhaka",
  shippingArea: "Mirpur",
  lat: "23.8069",
  lng: "90.3687",
};

// ── Part payments ───────────────────────────────────────────────
await step("Wholesaler records a part payment of 5,000 on order 10", async () => {
  const id = await byNumber("00010");
  const bill = await invoiceOf(id);
  await seller.api.customerPage.pay({
    kind: "order",
    id,
    invoiceIds: [bill.id],
    amount: 5000,
    idempotencyKey: randomUUID(),
    paymentAccountId: await cashOf(seller.id),
    paymentDate: today,
    paymentMethod: "cash",
  });
});
await step("Retailer pays 300 of order 20", async () => {
  const id = await byNumber("00020");
  const bill = await invoiceOf(id);
  await retailer.api.purchase.payOrderInvoices({
    orderId: id,
    invoiceIds: [bill.id],
    amount: 300,
    idempotencyKey: randomUUID(),
    paymentAccountId: await cashOf(retailer.id),
    paymentDate: today,
    paymentMethod: "cash",
  });
});

// ── Charges and an edited quantity, delivered in two invoices ───
await step("Order with charges and an edited quantity, one of two invoices delivered", async () => {
  await retailer.api.shopOwner.placeWarehouseOrder({
    warehouseSlug: seller.row.warehouseSlug!,
    items: [
      { variantId: 1, quantity: 10 },
      { variantId: 9, quantity: 8 },
    ],
    ...ship,
    customerNote: "Please send before noon",
  });
  const placed = await latestOrder(retailer.id);
  const [first, second] = await itemsOf(placed.id);
  await seller.api.warehouse.reviewOrder({
    orderId: placed.id,
    decision: "accept",
    items: [
      { itemId: first!.id, approvedQty: 6 },
      { itemId: second!.id, approvedQty: 8 },
    ],
    charges: {
      discount: { mode: "percent", value: 5 },
      vat: { mode: "amount", value: 100 },
      delivery: { mode: "amount", value: 150 },
      other: { mode: "amount", value: 50 },
    },
  });
  await seller.api.warehouse.createPartialDispatchInvoice({
    orderId: placed.id,
    items: [{ orderItemId: first!.id, quantity: 6 }],
  });
  const bill = await invoiceOf(placed.id);
  await seller.api.warehouse.configureDispatchFulfillment({
    invoiceId: bill.id,
    fulfillmentMode: "delivery",
  });
  await seller.api.warehouse.completeInvoice({ invoiceId: bill.id });
  await seller.api.warehouse.createPartialDispatchInvoice({
    orderId: placed.id,
    items: [{ orderItemId: second!.id, quantity: 8 }],
  });
});

// ── Returns: retailer to wholesaler, at every stage ─────────────
type Settle = "adjust" | "refund";
async function returnFrom(
  suffix: string,
  quantity: number,
  stage: "draft" | "pending" | "rejected" | "approved" | "collected" | Settle,
) {
  const orderId = await byNumber(suffix);
  const bill = await invoiceOf(orderId);
  const [line] = await itemsOf(orderId);
  const input = {
    invoiceId: bill.id,
    reason: "damaged" as const,
    notes: "Damaged on arrival",
    returnDate: today,
    lines: [{ orderItemId: line!.id, returnQty: quantity }],
  };
  if (stage === "draft") {
    await retailer.api.shopOwner.saveBuyerReturnDraft(input);
    return;
  }
  await retailer.api.shopOwner.submitBuyerReturn(input);
  const [made] = await db
    .select()
    .from(orderReturn)
    .where(and(eq(orderReturn.orderId, orderId)))
    .orderBy(desc(orderReturn.id))
    .limit(1);
  const returnId = made!.id;
  if (stage === "pending") return;
  if (stage === "rejected") {
    await seller.api.warehouse.rejectBuyerReturn({ returnId, reason: "Seal was broken" });
    return;
  }
  await seller.api.warehouse.acceptBuyerReturn({ returnId });
  if (stage === "approved") return;
  await seller.api.warehouse.collectBuyerReturn({ returnId });
  if (stage === "collected") return;
  await seller.api.warehouse.settleBuyerReturn({
    returnId,
    settlement: stage,
    amount: Number(line!.unitPrice) * quantity,
  });
}
await step("Return adjusted against the due (order 30, 1 unit)", () => returnFrom("00030", 1, "adjust"));
await step("Return refunded (order 35, paid, 2 units)", () => returnFrom("00035", 2, "refund"));
await step("Return pending (order 25)", () => returnFrom("00025", 1, "pending"));
await step("Return accepted (order 15)", () => returnFrom("00015", 1, "approved"));
await step("Return collected (order 40)", () => returnFrom("00040", 1, "collected"));
await step("Return rejected (order 45)", () => returnFrom("00045", 1, "rejected"));
await step("Return draft (order 5)", () => returnFrom("00005", 1, "draft"));
await step("Wholesaler cancels the invoice of order 14", async () => {
  const bill = await invoiceOf(await byNumber("00014"));
  await seller.api.warehouse.cancelInvoice({ invoiceId: bill.id, reason: "Truck broke down" });
});
await step("Retailer cancels a consumer invoice", async () => {
  const row = await db.query.order.findFirst({
    where: and(eq(order.shopId, retailer.id), eq(order.status, "invoiced"), eq(order.orderType, "b2c")),
  });
  await retailer.api.shopOwner.cancelIncomingInvoice({
    invoiceId: (await invoiceOf(row!.id)).id,
    reason: "Customer was not home",
  });
});

// ── Estimates ───────────────────────────────────────────────────
const nextWeek = new Date(Date.now() + 7 * 86_400_000);
const estimateFor = (customerId: string, extra: Record<string, unknown> = {}) =>
  seller.api.warehouseEstimate.createEstimate({
    customerIds: [customerId],
    items: [
      { variantId: 1, quantity: 10 },
      { variantId: 13, quantity: 20 },
    ],
    discountPercent: 0,
    validUntil: nextWeek,
    notes: "Price for this week",
    ...extra,
  } as never);
const latestEstimate = async (customerId: string) =>
  (await db.query.estimate.findFirst({
    where: (t, { eq: is }) => is(t.customerId, customerId),
    orderBy: (t, { desc: down }) => down(t.id),
  }))!;
await step("Estimate to the retailer: 5% discount and VAT", () =>
  estimateFor(retailer.id, { discountType: "percent", discountPercent: 5, vat: 120 }));
await step("Estimate to the retailer: 200 off, accepted as an order", async () => {
  await estimateFor(retailer.id, { discountType: "amount", discountAmount: 200 });
  const made = await latestEstimate(retailer.id);
  await retailer.api.customer.convertEstimateToOrder({
    estimateId: made.id,
    paymentMethod: "cash_on_delivery",
    ...ship,
  } as never);
});
await step("Estimate rejected by the retailer", async () => {
  await estimateFor(retailer.id);
  const made = await latestEstimate(retailer.id);
  await retailer.api.customer.rejectEstimate({ estimateId: made.id });
});
await step("Estimate kept as a draft", () => estimateFor(retailer.id, { asDraft: true }));
// ── A wholesaler buying from another ────────────────────────────
async function buy(stage: "pending" | "rejected" | "accepted" | "invoiced" | "delivered" | "cancelled") {
  await buyer.api.warehouse.placeWarehouseSupplierOrder({
    warehouseKey: seller.row.warehouseSlug!,
    items: [
      { variantId: 2, quantity: 12 },
      { variantId: 15, quantity: 30 },
    ],
    ...ship,
    shippingName: "Rahman Trading House",
    shippingPhone: "01700001101",
  });
  const placed = await latestOrder(buyer.id);
  if (stage === "pending") return placed.id;
  if (stage === "cancelled") {
    await buyer.api.warehouse.cancelWarehouseSupplierOrder({ orderId: placed.id });
    return placed.id;
  }
  await seller.api.warehouse.reviewOrder({
    orderId: placed.id,
    decision: stage === "rejected" ? "reject" : "accept",
    ...(stage === "rejected" ? { approvalNote: "Out of stock" } : {}),
  });
  if (stage === "rejected" || stage === "accepted") return placed.id;
  await seller.api.warehouse.createFullDispatchInvoice({ orderId: placed.id });
  const bill = await invoiceOf(placed.id);
  await seller.api.warehouse.configureDispatchFulfillment({ invoiceId: bill.id, fulfillmentMode: "delivery" });
  if (stage === "invoiced") return placed.id;
  await seller.api.warehouse.completeInvoice({ invoiceId: bill.id });
  await seller.api.customerPage.pay({
    kind: "order",
    id: placed.id,
    invoiceIds: [bill.id],
    amount: 1000,
    idempotencyKey: randomUUID(),
    paymentAccountId: await cashOf(seller.id),
    paymentDate: today,
    paymentMethod: "cash",
  });
  return placed.id;
}
for (const stage of ["cancelled", "rejected", "pending", "accepted", "invoiced", "delivered"] as const) {
  await step(`Wholesaler to wholesaler order, ${stage}`, () => buy(stage));
}
await step("Wholesaler cancels a wholesaler buyer's invoice", async () => {
  const id = await buy("invoiced");
  await seller.api.warehouse.cancelInvoice({ invoiceId: (await invoiceOf(id)).id, reason: "Truck broke down" });
});
// Only a customer who has ordered can get an estimate.
await step("Estimate to another wholesaler", () =>
  estimateFor(buyer.id, { discountType: "percent", discountPercent: 3 }));
process.exit(0);
