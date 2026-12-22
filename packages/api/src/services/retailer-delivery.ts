import { db } from "@bikalpo-project/db";
import {
  deliveryGroup,
  deliveryGroupInvoice,
  invoice,
  order,
  orderReturn,
  type PurchaseOrderProof,
  user,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  orderLineProductCode,
  orderLineSaleType,
  orderLineSize,
} from "../routers/helpers/product-codes";
import { purchaseOrderSummary } from "../routers/helpers/purchase-order-board";
import { lineCodeColumns } from "./sale-detail";
import { saleCustomerCode, saleLocation } from "./sale-info";

/**
 * The retailer's Delivery page (client 2026-12-23). The invoice is made on
 * the order; here it is delivered, as the wholesaler does from its Invoicing
 * page: by the shop, by a delivery man, or picked up with the consumer's code.
 */

export const RETAILER_DELIVERY_STATUSES = [
  "ready",
  "assigned",
  "delivering",
  "delivered",
  "failed",
  "cancel_invoice",
] as const;

export type RetailerDeliveryStatus =
  (typeof RETAILER_DELIVERY_STATUSES)[number];

type DeliveryInvoice = {
  deliveryStatus: string;
  fulfillmentMode: string | null;
  deliverymanId: string | null;
};

export function retailerDeliveryStatus(
  row: DeliveryInvoice,
): RetailerDeliveryStatus {
  switch (row.deliveryStatus) {
    case "delivered":
      return "delivered";
    case "returned":
      return "cancel_invoice";
    case "failed":
      return "failed";
    case "out_for_delivery":
      return "delivering";
    default:
      // "pending" is a pickup waiting, or a delivery in a group.
      return row.fulfillmentMode !== "self_pickup" && row.deliverymanId
        ? "assigned"
        : "ready";
  }
}

const withDeliveryMan = sql`(${invoice.fulfillmentMode} is distinct from 'self_pickup' and ${invoice.deliverymanId} is not null)`;

/** The same rule as `retailerDeliveryStatus`, for the list's filter. */
function statusCondition(status: RetailerDeliveryStatus): SQL {
  const waiting = inArray(invoice.deliveryStatus, ["not_assigned", "pending"]);
  switch (status) {
    case "ready":
      return and(waiting, sql`not ${withDeliveryMan}`)!;
    case "assigned":
      return and(waiting, withDeliveryMan)!;
    case "delivering":
      return eq(invoice.deliveryStatus, "out_for_delivery");
    case "cancel_invoice":
      return eq(invoice.deliveryStatus, "returned");
    default:
      return eq(invoice.deliveryStatus, status);
  }
}

type Dateish = Date | string | null | undefined;

export type RetailerDeliveryStep = {
  key: string;
  label: string;
  completed: boolean;
  date: Date | null;
  tone?: "danger";
};

/**
 * The client's Order Tracking: Ready → Assigned → Picked Up → Delivering →
 * Delivered. A trip records one start time, when the delivery man takes the
 * goods and leaves, so Picked Up and Delivering share it. A finished invoice
 * keeps only the steps it went through: the shop may deliver it without a
 * delivery man.
 */
export function retailerDeliveryTracking(
  row: DeliveryInvoice & { createdAt: Dateish; deliveredAt: Dateish },
  trip: { assignedAt: Dateish; startedAt: Dateish } | null,
  endedAt: Dateish = null,
): RetailerDeliveryStep[] {
  const date = (value: Dateish) => (value ? new Date(value) : null);
  const status = retailerDeliveryStatus(row);
  const delivered: RetailerDeliveryStep = {
    key: "delivered",
    label: row.fulfillmentMode === "self_pickup" ? "Picked Up" : "Delivered",
    completed: status === "delivered",
    date: status === "delivered" ? date(row.deliveredAt) : null,
  };
  const ready: RetailerDeliveryStep = {
    key: "ready",
    label: "Ready",
    completed: true,
    date: date(row.createdAt),
  };
  const onTheWay: RetailerDeliveryStep[] =
    row.fulfillmentMode === "self_pickup"
      ? []
      : [
          {
            key: "assigned",
            label: "Assigned",
            completed: !!trip?.assignedAt,
            date: date(trip?.assignedAt),
          },
          {
            key: "picked_up",
            label: "Picked Up",
            completed: !!trip?.startedAt,
            date: date(trip?.startedAt),
          },
          {
            key: "delivering",
            label: "Delivering",
            completed: !!trip?.startedAt,
            date: date(trip?.startedAt),
          },
        ];

  const reached = [ready, ...onTheWay.filter((step) => step.completed)];
  if (status === "delivered") return [...reached, delivered];
  if (status === "failed" || status === "cancel_invoice") {
    return [
      ...reached,
      {
        key: status,
        label: status === "failed" ? "Delivery Failed" : "Cancel Invoice",
        completed: true,
        date: date(endedAt),
        tone: "danger",
      },
    ];
  }
  return [ready, ...onTheWay, delivered];
}

export type RetailerDeliveryListInput = {
  status?: RetailerDeliveryStatus;
  mode?: "delivery" | "self_pickup";
  since?: string;
  search?: string;
  page: number;
  limit: number;
};

const FINISHED = ["delivered", "returned"] as const;

/** One row per invoiced consumer order; the ones still to deliver first. */
export async function listRetailerDeliveries(
  shopId: string,
  input: RetailerDeliveryListInput,
) {
  const rider = alias(user, "delivery_rider");
  const conditions: SQL[] = [
    eq(order.shopId, shopId),
    eq(order.orderType, "b2c"),
    eq(invoice.invoiceType, "main"),
  ];
  if (input.status) conditions.push(statusCondition(input.status));
  if (input.mode) {
    conditions.push(
      eq(
        invoice.fulfillmentMode,
        input.mode === "delivery" ? "internal_delivery" : "self_pickup",
      ),
    );
  }
  if (input.since) {
    conditions.push(gte(invoice.createdAt, new Date(input.since)));
  }
  if (input.search) {
    const term = `%${input.search}%`;
    conditions.push(
      or(
        ilike(order.orderNumber, term),
        ilike(invoice.invoiceNumber, term),
        ilike(order.shippingName, term),
        ilike(order.shippingPhone, term),
        ilike(user.name, term),
        ilike(rider.name, term),
      )!,
    );
  }
  const where = and(...conditions);
  const finished = inArray(invoice.deliveryStatus, [...FINISHED]);

  const [rows, [{ total } = { total: 0 }]] = await Promise.all([
    db
      .select({
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: sql<string>`coalesce(${user.name}, ${order.shippingName})`,
        fulfillmentMode: invoice.fulfillmentMode,
        deliveryStatus: invoice.deliveryStatus,
        deliverymanId: invoice.deliverymanId,
        deliverymanName: rider.name,
        amount: invoice.grandTotal,
      })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .leftJoin(user, eq(order.userId, user.id))
      .leftJoin(rider, eq(invoice.deliverymanId, rider.id))
      .where(where)
      .orderBy(
        sql`case when ${finished} then 1 else 0 end`,
        desc(invoice.createdAt),
        desc(invoice.id),
      )
      .limit(input.limit)
      .offset((input.page - 1) * input.limit),
    db
      .select({ total: count() })
      .from(invoice)
      .innerJoin(order, eq(invoice.orderId, order.id))
      .leftJoin(user, eq(order.userId, user.id))
      .leftJoin(rider, eq(invoice.deliverymanId, rider.id))
      .where(where),
  ]);

  return {
    deliveries: rows.map((row) => ({
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      customerName: row.customerName,
      fulfillmentMode: row.fulfillmentMode,
      deliverymanName: row.deliverymanName,
      amount: Number(row.amount) || 0,
      status: retailerDeliveryStatus(row),
      finished: (FINISHED as readonly string[]).includes(row.deliveryStatus),
    })),
    pagination: {
      page: input.page,
      limit: input.limit,
      totalCount: total,
      totalPages: Math.max(1, Math.ceil(total / input.limit)),
    },
  };
}

/** The shop's delivery men, with the trip each one has open. */
async function availableDeliverymen(shopId: string) {
  const [riders, trips] = await Promise.all([
    db
      .select({ id: user.id, name: user.name, phone: user.phoneNumber })
      .from(user)
      .where(
        and(
          eq(user.shopId, shopId),
          eq(user.role, "deliveryman"),
          or(isNull(user.banned), eq(user.banned, false)),
        ),
      )
      .orderBy(asc(user.name)),
    db
      .select({
        deliverymanId: deliveryGroup.deliverymanId,
        status: deliveryGroup.status,
        orders: sql<number>`count(${deliveryGroupInvoice.id}) filter (where ${deliveryGroupInvoice.status} = 'pending')::int`,
      })
      .from(deliveryGroup)
      .leftJoin(
        deliveryGroupInvoice,
        eq(deliveryGroupInvoice.groupId, deliveryGroup.id),
      )
      .where(
        and(
          eq(deliveryGroup.shopId, shopId),
          isNotNull(deliveryGroup.deliverymanId),
          inArray(deliveryGroup.status, ["assigned", "out_for_delivery"]),
        ),
      )
      .groupBy(deliveryGroup.id),
  ]);
  return riders.map((entry) => {
    const own = trips.filter((trip) => trip.deliverymanId === entry.id);
    return {
      ...entry,
      onTrip: own.some((trip) => trip.status === "out_for_delivery"),
      waitingOrders: own.reduce((sum, trip) => sum + Number(trip.orders), 0),
    };
  });
}

/** One order's delivery: its invoice, where it is, and who can take it. */
export async function getRetailerDelivery(shopId: string, orderId: number) {
  const detail = await db.query.order.findFirst({
    where: and(
      eq(order.id, orderId),
      eq(order.shopId, shopId),
      eq(order.orderType, "b2c"),
    ),
    with: { items: { with: lineCodeColumns } },
  });
  // One order has one invoice (client 2026-12-21).
  const bill = detail
    ? await db.query.invoice.findFirst({
        where: and(
          eq(invoice.orderId, detail.id),
          eq(invoice.invoiceType, "main"),
        ),
        with: {
          items: true,
          deliveryman: { columns: { id: true, name: true, phoneNumber: true } },
        },
      })
    : undefined;
  if (!detail || !bill) {
    throw new ORPCError("NOT_FOUND", {
      message: "This order has no invoice to deliver",
    });
  }

  const status = retailerDeliveryStatus(bill);
  const needsDeliveryman =
    bill.fulfillmentMode === "internal_delivery" &&
    ["ready", "assigned", "failed"].includes(status);
  const [purchase, customerCode, link, returned, shop, deliverymen] =
    await Promise.all([
      purchaseOrderSummary(detail, [bill], { receiveByShipment: false }),
      saleCustomerCode({ userId: detail.userId }),
      // A failed trip stays as history; a new one follows it.
      bill.deliveryStatus === "not_assigned"
        ? undefined
        : db.query.deliveryGroupInvoice.findFirst({
            where: eq(deliveryGroupInvoice.invoiceId, bill.id),
            with: { group: true },
            orderBy: [desc(deliveryGroupInvoice.id)],
          }),
      status === "cancel_invoice"
        ? db.query.orderReturn.findFirst({
            where: eq(orderReturn.invoiceId, bill.id),
            columns: { createdAt: true, reason: true },
            orderBy: [desc(orderReturn.id)],
          })
        : undefined,
      db.query.user.findFirst({
        where: eq(user.id, shopId),
        columns: { shopAddress: true },
      }),
      needsDeliveryman ? availableDeliverymen(shopId) : [],
    ]);

  const lineById = new Map(detail.items.map((line) => [line.id, line]));
  const money = (value: string | null) => Number(value ?? 0) || 0;

  return {
    order: {
      id: detail.id,
      orderNumber: detail.orderNumber,
      customerName: detail.shippingName,
      customerCode,
      customerPhone: detail.shippingPhone,
      address: saleLocation([
        detail.shippingAddress,
        detail.shippingArea,
        detail.shippingCity,
      ]),
      customerNote: detail.customerNote,
      paymentMethod: detail.paymentMethod,
      paymentPlan: detail.paymentPlan,
    },
    invoice: {
      id: bill.id,
      invoiceNumber: bill.invoiceNumber,
      createdAt: bill.createdAt,
      fulfillmentMode: bill.fulfillmentMode,
      status,
      finished: (FINISHED as readonly string[]).includes(bill.deliveryStatus),
      note: bill.adminNotes,
      proofs: bill.proofs ?? [],
      items: bill.items.map((item) => {
        const line = item.orderItemId
          ? lineById.get(item.orderItemId)
          : undefined;
        return {
          id: item.id,
          productName: item.productName,
          productCode: line ? orderLineProductCode(line) : null,
          saleType: line ? orderLineSaleType(line) : null,
          variantSize: line
            ? orderLineSize({
                productSize: line.productSize,
                variant: line.variant,
              })
            : null,
          quantity: item.quantity,
          unitPrice: money(item.unitPrice),
        };
      }),
      charges: {
        subtotal: money(bill.subtotal),
        discount: money(bill.discountAmount),
        vat: money(bill.taxAmount),
        delivery: money(bill.deliveryCharge) + money(bill.shippingCharge),
        other: money(bill.otherCharge),
        grandTotal: money(bill.grandTotal),
      },
    },
    payment: purchase.payment,
    tracking: retailerDeliveryTracking(
      bill,
      link?.group ?? null,
      returned?.createdAt ?? link?.group.completedAt,
    ),
    /** Why the delivery failed, or the invoice was cancelled. */
    reason:
      status === "failed"
        ? (link?.failedReason ?? null)
        : (returned?.reason ?? null),
    deliveryman: bill.deliveryman
      ? {
          id: bill.deliveryman.id,
          name: bill.deliveryman.name,
          phone: bill.deliveryman.phoneNumber,
        }
      : null,
    deliverymen,
    /** Empty cylinders the consumer hands back with an Exchange. */
    empties: detail.items
      .filter((line) => line.expectedEmptyPackQty > 0)
      .map((line) => ({
        orderItemId: line.id,
        productName: line.productName,
        expectedEmptyPackQty: line.expectedEmptyPackQty,
        exchangeCreditAmount: Number(line.exchangeCreditAmount),
      })),
    // Self pickup needs a shop address to collect from.
    pickupAvailable: !!shop?.shopAddress?.trim(),
  };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** "Delivery 23 Dec 2026", what the delivery man sees over his orders. */
function tripName(date: Date) {
  const day = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  });
  return `Delivery ${day}`;
}

/**
 * Gives one invoice to a delivery man, or to another one while the trip has
 * not started. A delivery man has one open trip: orders given to him before
 * he leaves join it. A failed delivery goes out again on a new trip.
 */
export async function assignRetailerDelivery(
  tx: Tx,
  input: { shopId: string; invoiceId: number; deliverymanId: string },
) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${input.invoiceId})`);
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${input.deliverymanId}))`,
  );
  const bill = await tx.query.invoice.findFirst({
    where: eq(invoice.id, input.invoiceId),
    with: { order: true },
  });
  if (
    !bill?.order ||
    bill.order.shopId !== input.shopId ||
    bill.order.orderType !== "b2c"
  ) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }
  const refuse = (message: string): never => {
    throw new ORPCError("BAD_REQUEST", { message });
  };
  const status = retailerDeliveryStatus(bill);
  if (status === "delivering") {
    refuse(`${bill.invoiceNumber} is already out for delivery`);
  }
  if (status === "delivered" || status === "cancel_invoice") {
    refuse(
      `${bill.invoiceNumber} is already ${status === "delivered" ? "delivered" : "cancelled"}`,
    );
  }
  if (bill.fulfillmentMode !== "internal_delivery") {
    refuse(
      bill.fulfillmentMode === "self_pickup"
        ? "The customer picks this order up, so it needs no delivery man"
        : `Choose how ${bill.invoiceNumber} reaches the customer first`,
    );
  }

  const rider = await tx.query.user.findFirst({
    where: and(
      eq(user.id, input.deliverymanId),
      eq(user.shopId, input.shopId),
      eq(user.role, "deliveryman"),
      or(isNull(user.banned), eq(user.banned, false)),
    ),
    columns: { id: true, name: true, phoneNumber: true },
  });
  if (!rider) {
    throw new ORPCError("NOT_FOUND", { message: "Delivery man not found" });
  }

  const [openTrip, current] = await Promise.all([
    tx.query.deliveryGroup.findFirst({
      where: and(
        eq(deliveryGroup.shopId, input.shopId),
        eq(deliveryGroup.deliverymanId, rider.id),
        inArray(deliveryGroup.status, ["assigned", "out_for_delivery"]),
      ),
      // "out_for_delivery" sorts after "assigned": a trip on the road wins.
      orderBy: [desc(deliveryGroup.status), desc(deliveryGroup.id)],
    }),
    tx.query.deliveryGroupInvoice.findFirst({
      where: and(
        eq(deliveryGroupInvoice.invoiceId, bill.id),
        eq(deliveryGroupInvoice.status, "pending"),
      ),
      with: { group: true },
    }),
  ]);
  if (openTrip?.status === "out_for_delivery") {
    refuse(
      `${rider.name} is out on a delivery. Choose another delivery man, or wait for the trip to finish.`,
    );
  }
  const result = {
    success: true,
    message: `${bill.invoiceNumber} is assigned to ${rider.name}`,
  };
  if (current && current.groupId === openTrip?.id) return result;

  let trip = openTrip;
  if (!trip) {
    [trip] = await tx
      .insert(deliveryGroup)
      .values({
        groupName: tripName(new Date()),
        shopId: input.shopId,
        deliverymanId: rider.id,
        status: "assigned",
        assignedAt: new Date(),
      })
      .returning();
  }
  // The trip must still be waiting: the delivery man may leave meanwhile.
  const [joined] = trip
    ? await tx
        .update(deliveryGroup)
        .set({ totalInvoices: sql`${deliveryGroup.totalInvoices} + 1` })
        .where(
          and(
            eq(deliveryGroup.id, trip.id),
            eq(deliveryGroup.status, "assigned"),
          ),
        )
        .returning()
    : [];
  if (!joined) {
    return refuse(`${rider.name} has just left for a delivery`);
  }

  if (current) await leaveTrip(tx, current);
  await tx.insert(deliveryGroupInvoice).values({
    groupId: joined.id,
    invoiceId: bill.id,
    sequence: joined.totalInvoices - 1,
    status: "pending",
  });
  await tx
    .update(invoice)
    .set({
      deliveryStatus: "pending",
      deliverymanId: rider.id,
      vehicleType: joined.vehicleType,
      expectedDeliveryAt: joined.expectedDeliveryAt,
    })
    .where(eq(invoice.id, bill.id));
  await tx
    .update(order)
    .set({
      riderName: rider.name,
      riderPhone: rider.phoneNumber,
      // It was on its way until the delivery failed; now it waits again.
      ...(status === "failed" ? { status: "invoiced" as const } : {}),
    })
    .where(eq(order.id, bill.order.id));
  return result;
}

/** Takes an invoice off a trip that has not started. */
async function leaveTrip(
  tx: Tx,
  link: { id: number; groupId: number; group: { status: string } },
) {
  if (!["pending_assignment", "assigned"].includes(link.group.status)) {
    throw new ORPCError("BAD_REQUEST", {
      message: "The delivery man can't be changed after the trip starts",
    });
  }
  await tx
    .delete(deliveryGroupInvoice)
    .where(eq(deliveryGroupInvoice.id, link.id));
  const [left] = await tx
    .select({ count: count() })
    .from(deliveryGroupInvoice)
    .where(eq(deliveryGroupInvoice.groupId, link.groupId));
  if ((left?.count ?? 0) === 0) {
    await tx.delete(deliveryGroup).where(eq(deliveryGroup.id, link.groupId));
  } else {
    await tx
      .update(deliveryGroup)
      .set({ totalInvoices: sql`${deliveryGroup.totalInvoices} - 1` })
      .where(eq(deliveryGroup.id, link.groupId));
  }
}

/** The note and proof files on the invoice, e.g. a photo of the handover. */
export async function saveRetailerDeliveryNotes(
  shopId: string,
  input: { invoiceId: number; note: string; proofs: PurchaseOrderProof[] },
) {
  const [saved] = await db
    .update(invoice)
    .set({
      adminNotes: input.note || null,
      proofs: input.proofs.length > 0 ? input.proofs : null,
    })
    .where(
      and(
        eq(invoice.id, input.invoiceId),
        inArray(
          invoice.orderId,
          db
            .select({ id: order.id })
            .from(order)
            .where(and(eq(order.shopId, shopId), eq(order.orderType, "b2c"))),
        ),
      ),
    )
    .returning({ id: invoice.id });
  if (!saved) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }
  return { success: true };
}
