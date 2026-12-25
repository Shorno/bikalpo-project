import { db } from "@bikalpo-project/db";
import { invoice, order, user } from "@bikalpo-project/db/schema";
import { and, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { invoiceBalances } from "../../services/invoice-balance";
import { dhakaDateString } from "../../utils/date";
import { applicationNumbers } from "./supplier-pages";

/** An order with something due, oldest first: what supplier Pay offers. */
export type PayableOrder = {
  id: number;
  number: string;
  date: Date;
  due: number;
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * What a buyer owes each wholesaler it orders from on the platform: its
 * delivered invoices, by the rule of the wholesaler's own Receivable page, so
 * both sides always show the same amount. An invoice on its way is not owed
 * yet.
 */
export async function platformPayables(ownerId: string) {
  const invoices = await db
    .select({
      id: invoice.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderedAt: order.createdAt,
      warehouseId: order.warehouseId,
      deliveredAt: invoice.deliveredAt,
      createdAt: invoice.createdAt,
    })
    .from(invoice)
    .innerJoin(order, eq(invoice.orderId, order.id))
    .where(
      and(
        eq(order.userId, ownerId),
        eq(order.orderType, "b2b"),
        isNotNull(order.warehouseId),
        ne(order.warehouseId, ownerId),
        eq(invoice.deliveryStatus, "delivered"),
      ),
    );
  if (invoices.length === 0) return [];

  const balances = await invoiceBalances(invoices.map((row) => row.orderId));
  const bySupplier = new Map<
    string,
    { due: number; since: Date; orders: Map<number, PayableOrder> }
  >();
  for (const row of invoices) {
    const due = balances.get(row.id)?.due ?? 0;
    if (due <= 0 || !row.warehouseId) continue;
    const date = row.deliveredAt ?? row.createdAt;
    const entry = bySupplier.get(row.warehouseId) ?? {
      due: 0,
      since: date,
      orders: new Map<number, PayableOrder>(),
    };
    entry.due = round(entry.due + due);
    if (date < entry.since) entry.since = date;
    const known = entry.orders.get(row.orderId);
    entry.orders.set(row.orderId, {
      id: row.orderId,
      number: row.orderNumber,
      date: row.orderedAt,
      due: round((known?.due ?? 0) + due),
    });
    bySupplier.set(row.warehouseId, entry);
  }
  if (bySupplier.size === 0) return [];

  const ids = [...bySupplier.keys()];
  const [suppliers, codes] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        warehouseName: user.warehouseName,
      })
      .from(user)
      .where(inArray(user.id, ids)),
    applicationNumbers(ids),
  ]);
  return suppliers.flatMap((row) => {
    const entry = bySupplier.get(row.id);
    if (!entry) return [];
    return [
      {
        id: row.id,
        code: codes.get(row.id) ?? null,
        name: row.warehouseName || row.name,
        due: entry.due,
        dueSince: dhakaDateString(entry.since),
        orders: [...entry.orders.values()].sort(
          (a, b) => a.date.getTime() - b.date.getTime(),
        ),
      },
    ];
  });
}
