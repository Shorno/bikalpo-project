import { db } from "@bikalpo-project/db";
import {
  damageEntry,
  damageEntryItem,
  financialLedger,
  invoice,
  invoiceItem,
  order,
  orderItem,
  orderReturn,
  productVariant,
  purchase,
  purchaseItem,
  stockAdjustment,
  stockAdjustmentItem,
  stockEntry,
  warehouseDamageEntry,
  warehouseDamageItem,
  warehousePosSale,
  warehousePosSaleItem,
} from "@bikalpo-project/db/schema";
import { and, eq, gt, inArray, isNotNull, type SQL } from "drizzle-orm";
import {
  landedCosts,
  type StockMove,
  stockCostFigures,
} from "./stock-cost-figures";

export type StockOwner = { ownerId: string; ownerType: "shop" | "warehouse" };

const number = (value: string | number | null | undefined) =>
  Number(value ?? 0) || 0;
/** A date without a time: the middle of that day in Bangladesh. */
const noon = (date: string) => new Date(`${date}T12:00:00.000+06:00`);

/**
 * The cost of everything an owner sold, and what came into its stock, by
 * date. Profit & Loss, the Balance Sheet and Financial Overview all read it,
 * so they always agree. It is worked out from the invoices and bills
 * themselves, from the first one: which cost a sale gets depends on what was
 * sold before it.
 */
export async function stockCosts(owner: StockOwner) {
  const [moves, daybook] = await Promise.all([
    Promise.all([
      invoiceMoves(owner, "bought"),
      invoiceMoves(owner, "sold"),
      returnMoves(owner, "bought"),
      returnMoves(owner, "sold"),
      supplierPurchases(owner),
      addedStock(owner),
      posSales(owner),
      damagedStock(owner),
      countedStock(owner),
    ]),
    daybookGoods(owner),
  ]);
  const figures = stockCostFigures(moves.flat());
  return {
    ...figures,
    costs: [...figures.costs, ...daybook.costs],
    purchases: [...figures.purchases, ...daybook.purchases],
  };
}

type Dated = { at: Date; amount: number };

export function costBetween(rows: Dated[], from: Date, to: Date) {
  return rows.reduce(
    (sum, row) => (row.at >= from && row.at <= to ? sum + row.amount : sum),
    0,
  );
}

/** Inventory Asset at the end of a day: bought, less what was sold or lost. */
export function inventoryAsset(
  stock: { costs: Dated[]; purchases: Dated[] },
  at: Date,
) {
  const start = new Date(0);
  return (
    costBetween(stock.purchases, start, at) -
    costBetween(stock.costs, start, at)
  );
}

function ordersOf(owner: StockOwner, side: "bought" | "sold"): SQL | undefined {
  if (side === "bought") {
    return and(eq(order.userId, owner.ownerId), eq(order.orderType, "b2b"));
  }
  return owner.ownerType === "shop"
    ? and(eq(order.shopId, owner.ownerId), eq(order.orderType, "b2c"))
    : and(eq(order.warehouseId, owner.ownerId), eq(order.orderType, "b2b"));
}

/**
 * How many of the buyer's own units one ordered unit is: the wholesaler may
 * sell a sack that the retailer keeps as packs.
 */
function buyerUnits(line: {
  conversionFactor: string | null;
  convertedQty: string | null;
  receivedQty: string | number | null;
}) {
  const converted = number(line.convertedQty);
  const received = number(line.receivedQty);
  return converted > 0 && received > 0
    ? converted / received
    : number(line.conversionFactor) || 1;
}

/**
 * What the empties of an Exchange line are worth, for `quantity` cylinders. A
 * customer who brought none paid the New price instead, so those don't count.
 */
function emptiesOf(
  line: {
    convertedToNewQty: number | null;
    emptyPrice: string | null;
    modifiedQty: number | null;
    orderedQty: number | null;
    saleMode: string | null;
  },
  quantity: number,
) {
  const ordered = number(line.modifiedQty ?? line.orderedQty);
  if (line.saleMode !== "exchange" || ordered <= 0) return 0;
  const brought = Math.max(0, 1 - number(line.convertedToNewQty) / ordered);
  return quantity * brought * number(line.emptyPrice);
}

const exchangeColumns = {
  convertedToNewQty: orderItem.convertedToNewQty,
  emptyPrice: orderItem.exchangeCreditAmount,
  modifiedQty: orderItem.modifiedQty,
  orderedQty: orderItem.quantity,
  saleMode: orderItem.cylinderSaleMode,
};

/** Delivered order invoices, on the day they were delivered. */
async function invoiceMoves(
  owner: StockOwner,
  side: "bought" | "sold",
): Promise<StockMove[]> {
  const rows = await db
    .select({
      invoiceId: invoice.id,
      grandTotal: invoice.grandTotal,
      deliveredAt: invoice.deliveredAt,
      createdAt: invoice.createdAt,
      lineId: invoiceItem.id,
      orderItemId: invoiceItem.orderItemId,
      productId: invoiceItem.productId,
      variantId: invoiceItem.variantId,
      quantity: invoiceItem.quantity,
      inventoryQty: invoiceItem.inventoryQty,
      price: invoiceItem.lineTotal,
      ownVariantId: orderItem.targetVariantId,
      conversionFactor: orderItem.conversionFactor,
      convertedQty: orderItem.convertedQty,
      receivedQty: orderItem.receivedQty,
      ...exchangeColumns,
    })
    .from(invoice)
    .innerJoin(order, eq(invoice.orderId, order.id))
    .leftJoin(invoiceItem, eq(invoiceItem.invoiceId, invoice.id))
    .leftJoin(orderItem, eq(invoiceItem.orderItemId, orderItem.id))
    .where(and(ordersOf(owner, side), eq(invoice.deliveryStatus, "delivered")));

  const lines = rows.map((row) => {
    const ordered = number(row.quantity);
    return {
      invoiceId: row.invoiceId,
      total: number(row.grandTotal),
      at: row.deliveredAt ?? row.createdAt,
      empties: emptiesOf(row, ordered),
      line: `order:${row.orderItemId ?? `invoice-${row.lineId}`}`,
      price: number(row.price),
      quantity:
        side === "bought"
          ? // An invoice without its lines is still stock that was paid for.
            row.lineId === null
            ? 1
            : ordered * buyerUnits(row)
          : number(row.inventoryQty) || ordered,
      // Without a variant it can't be matched, so it only stays in the stock.
      variantId:
        (side === "bought" ? row.ownVariantId : null) ??
        row.variantId ??
        -(row.productId ?? 0),
    };
  });
  if (side === "sold") {
    return lines.map(({ at, empties, line, quantity, variantId }) => ({
      at,
      empties,
      kind: "sold",
      line,
      quantity,
      variantId,
    }));
  }
  const invoices = new Map<number, typeof lines>();
  for (const line of lines) {
    invoices.set(line.invoiceId, [
      ...(invoices.get(line.invoiceId) ?? []),
      line,
    ]);
  }
  // The invoice total has the discount, tax and delivery in it.
  return [...invoices.values()].flatMap((own) =>
    landedCosts(own[0]?.total ?? 0, own).map(
      ({ at, cost, empties, line, quantity, variantId }) => ({
        at,
        cost,
        empties,
        kind: "bought" as const,
        line,
        quantity,
        variantId,
      }),
    ),
  );
}

/** Settled returns, on the day the goods came back, as the sale is reduced. */
async function returnMoves(
  owner: StockOwner,
  side: "bought" | "sold",
): Promise<StockMove[]> {
  const rows = await db
    .select({
      amount: orderReturn.settlementAmount,
      collectedAt: orderReturn.collectedAt,
      items: orderReturn.items,
    })
    .from(orderReturn)
    .innerJoin(order, eq(orderReturn.orderId, order.id))
    .where(
      and(
        ordersOf(owner, side),
        isNotNull(orderReturn.settlement),
        isNotNull(orderReturn.collectedAt),
        // Approved without putting the goods back: they stay a cost.
        side === "sold" ? gt(orderReturn.restocked, 0) : undefined,
      ),
    );
  const itemIds = [
    ...new Set(
      rows.flatMap((row) => (row.items ?? []).map((item) => item.orderItemId)),
    ),
  ];
  if (itemIds.length === 0) return [];
  const orderLines = await db
    .select({
      id: orderItem.id,
      variantId: orderItem.variantId,
      ownVariantId: orderItem.targetVariantId,
      ...exchangeColumns,
      inventoryQty: orderItem.inventoryQty,
      conversionFactor: orderItem.conversionFactor,
      convertedQty: orderItem.convertedQty,
      receivedQty: orderItem.receivedQty,
    })
    .from(orderItem)
    .where(inArray(orderItem.id, itemIds));
  const byId = new Map(orderLines.map((line) => [line.id, line]));

  return rows.flatMap((row): StockMove[] => {
    const at = row.collectedAt;
    if (!at) return [];
    const items = (row.items ?? []).flatMap((item) => {
      const line = byId.get(item.orderItemId);
      const returned = number(item.quantity);
      if (!line) return [];
      const ordered = number(line.modifiedQty ?? line.orderedQty);
      const sellerUnits =
        ordered > 0 && number(line.inventoryQty) > 0
          ? number(line.inventoryQty) / ordered
          : 1;
      const variantId =
        (side === "bought" ? line.ownVariantId : null) ?? line.variantId;
      if (variantId === null) return [];
      return [
        {
          empties: emptiesOf(line, returned),
          line: `order:${line.id}`,
          price: returned * number(item.unitPrice),
          quantity:
            returned * (side === "bought" ? buyerUnits(line) : sellerUnits),
          variantId,
        },
      ];
    });
    if (side === "sold") {
      return items.map(({ empties, line, quantity, variantId }) => ({
        at,
        empties,
        kind: "sale_return",
        line,
        quantity,
        variantId,
      }));
    }
    return landedCosts(number(row.amount), items).map(
      ({ cost, empties, line, quantity, variantId }) => ({
        at,
        empties,
        kind: "purchase_return",
        line,
        quantity,
        value: cost,
        variantId,
      }),
    );
  });
}

/** Stock received from suppliers the owner added by hand. */
async function supplierPurchases(owner: StockOwner): Promise<StockMove[]> {
  const rows = await db
    .select({
      id: purchase.id,
      total: purchase.total,
      receivedAt: purchase.receivedAt,
      lineId: purchaseItem.id,
      variantId: purchaseItem.variantId,
      quantity: purchaseItem.quantity,
      price: purchaseItem.totalCost,
      emptiesGiven: purchaseItem.exchangeQty,
      emptyPrice: productVariant.exchangeCreditAmount,
    })
    .from(purchase)
    .leftJoin(purchaseItem, eq(purchaseItem.purchaseId, purchase.id))
    .leftJoin(productVariant, eq(purchaseItem.variantId, productVariant.id))
    .where(
      and(
        eq(purchase.warehouseId, owner.ownerId),
        eq(purchase.ownerType, owner.ownerType),
        eq(purchase.status, "received"),
        isNotNull(purchase.receivedAt),
      ),
    );
  const bills = new Map<number, typeof rows>();
  for (const row of rows) {
    bills.set(row.id, [...(bills.get(row.id) ?? []), row]);
  }
  return [...bills.values()].flatMap((bill) =>
    landedCosts(
      number(bill[0]?.total),
      bill.map((row) => ({
        at: row.receivedAt ?? new Date(0),
        empties: number(row.emptiesGiven) * number(row.emptyPrice),
        price: number(row.price),
        quantity: row.lineId === null ? 1 : number(row.quantity),
        variantId: row.variantId ?? 0,
      })),
    ).map(({ at, cost, empties, quantity, variantId }) => ({
      at,
      cost,
      empties,
      kind: "bought" as const,
      quantity,
      variantId,
    })),
  );
}

/** A wholesaler's Add Stock, with the cost typed there. */
async function addedStock(owner: StockOwner): Promise<StockMove[]> {
  if (owner.ownerType !== "warehouse") return [];
  const rows = await db
    .select({
      at: stockEntry.createdAt,
      cost: stockEntry.totalCost,
      quantity: stockEntry.inventoryDelta,
      variantId: stockEntry.variantId,
    })
    .from(stockEntry)
    .where(eq(stockEntry.warehouseId, owner.ownerId));
  return rows.map((row) => ({
    at: row.at,
    cost: number(row.cost),
    kind: "bought",
    quantity: number(row.quantity),
    variantId: row.variantId,
  }));
}

async function posSales(owner: StockOwner): Promise<StockMove[]> {
  const rows = await db
    .select({
      at: warehousePosSale.createdAt,
      id: warehousePosSaleItem.id,
      productId: warehousePosSaleItem.productId,
      quantity: warehousePosSaleItem.quantity,
      variantId: warehousePosSaleItem.variantId,
      saleMode: warehousePosSaleItem.saleMode,
      // A POS sale doesn't keep the price of the empty, so it is today's.
      emptyPrice: productVariant.exchangeCreditAmount,
    })
    .from(warehousePosSaleItem)
    .innerJoin(
      warehousePosSale,
      eq(warehousePosSaleItem.saleId, warehousePosSale.id),
    )
    .leftJoin(
      productVariant,
      eq(warehousePosSaleItem.variantId, productVariant.id),
    )
    .where(
      and(
        owner.ownerType === "shop"
          ? eq(warehousePosSale.shopId, owner.ownerId)
          : eq(warehousePosSale.warehouseId, owner.ownerId),
        eq(warehousePosSale.status, "completed"),
      ),
    );
  return rows.map((row) => ({
    at: row.at,
    empties:
      row.saleMode === "exchange"
        ? number(row.quantity) * number(row.emptyPrice)
        : 0,
    kind: "sold",
    line: `pos:${row.id}`,
    quantity: number(row.quantity),
    variantId: row.variantId ?? -(row.productId ?? 0),
  }));
}

/** Damage entries: that stock is gone, so its cost is counted. */
async function damagedStock(owner: StockOwner): Promise<StockMove[]> {
  const rows =
    owner.ownerType === "shop"
      ? await db
          .select({
            day: damageEntry.entryDate,
            quantity: damageEntryItem.qty,
            variantId: damageEntryItem.variantId,
          })
          .from(damageEntryItem)
          .innerJoin(
            damageEntry,
            eq(damageEntryItem.damageEntryId, damageEntry.id),
          )
          .where(
            and(
              eq(damageEntry.shopId, owner.ownerId),
              eq(damageEntry.status, "active"),
            ),
          )
      : await db
          .select({
            day: warehouseDamageEntry.entryDate,
            quantity: warehouseDamageItem.quantity,
            variantId: warehouseDamageItem.variantId,
          })
          .from(warehouseDamageItem)
          .innerJoin(
            warehouseDamageEntry,
            eq(warehouseDamageItem.damageEntryId, warehouseDamageEntry.id),
          )
          .where(
            and(
              eq(warehouseDamageEntry.warehouseId, owner.ownerId),
              eq(warehouseDamageEntry.status, "posted"),
            ),
          );
  return rows.map((row) => ({
    at: noon(row.day),
    kind: "lost",
    quantity: number(row.quantity),
    variantId: row.variantId,
  }));
}

/** A wholesaler's Stock Adjustment, once it changed the stock. */
async function countedStock(owner: StockOwner): Promise<StockMove[]> {
  if (owner.ownerType !== "warehouse") return [];
  const rows = await db
    .select({
      change: stockAdjustmentItem.adjustQty,
      day: stockAdjustment.adjustmentDate,
      variantId: stockAdjustmentItem.variantId,
    })
    .from(stockAdjustmentItem)
    .innerJoin(
      stockAdjustment,
      eq(stockAdjustmentItem.adjustmentId, stockAdjustment.id),
    )
    .where(
      and(
        eq(stockAdjustment.warehouseId, owner.ownerId),
        inArray(stockAdjustment.status, ["submitted", "approved"]),
      ),
    );
  return rows.map((row) => ({
    at: noon(row.day),
    kind: number(row.change) < 0 ? "lost" : "found",
    quantity: Math.abs(number(row.change)),
    variantId: row.variantId,
  }));
}

/**
 * Daybook > Create Purchase and Product Sale have amounts but no product, so
 * a sale there costs what was typed with it.
 */
async function daybookGoods(owner: StockOwner) {
  const rows = await db
    .select({
      amount: financialLedger.amount,
      at: financialLedger.createdAt,
      description: financialLedger.description,
      direction: financialLedger.direction,
      entryType: financialLedger.entryType,
    })
    .from(financialLedger)
    .where(
      and(
        eq(financialLedger.ownerId, owner.ownerId),
        eq(financialLedger.ownerType, owner.ownerType),
        eq(financialLedger.referenceType, "adjustment"),
        inArray(financialLedger.entryType, [
          "purchase_cash",
          "purchase_credit",
          "sale",
        ]),
      ),
    );
  const dated = (row: (typeof rows)[number]) => ({
    amount: number(row.amount),
    at: row.at,
  });
  return {
    costs: rows
      .filter(
        (row) =>
          row.entryType === "sale" &&
          row.direction === "debit" &&
          /\|\s*COGS\s*$/.test(row.description ?? ""),
      )
      .map((row) => ({ ...dated(row), kind: "sold" as const })),
    purchases: rows.filter((row) => row.entryType !== "sale").map(dated),
  };
}
