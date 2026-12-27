import { db } from "@bikalpo-project/db";
import { order, orderReturn, user } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, isNotNull, ne, type SQL } from "drizzle-orm";
import {
  orderLineProductCode,
  orderLineSaleType,
  orderLineSize,
} from "../routers/helpers/product-codes";
import { dhakaDateString } from "../utils/date";

/**
 * Returns listed per invoice (client 2026-12-18), on both sides of a
 * wholesaler: Sales Management → Return (what its customers returned to it)
 * and Purchase Management → Return (what it returned to its suppliers, view
 * only). The detail is laid out like the Purchase Order detail.
 */

export type ReturnSide = "sales" | "purchase";

/** A wholesaler, or a retailer (by its shop tenant id). */
export type ReturnOwner = { kind: "warehouse" | "shop"; id: string };

function sideScope(side: ReturnSide, owner: ReturnOwner): SQL {
  if (side === "sales") {
    // A buyer's draft stays private until it is confirmed.
    return owner.kind === "warehouse"
      ? and(
          eq(order.warehouseId, owner.id),
          eq(order.orderType, "b2b"),
          ne(orderReturn.status, "draft"),
        )!
      : and(
          eq(order.shopId, owner.id),
          eq(order.orderType, "b2c"),
          ne(orderReturn.status, "draft"),
        )!;
  }
  // Purchases: its own return requests to a wholesaler. A cancel after
  // invoice is listed on the seller's side only (client rules 2026-12-20).
  return and(
    eq(order.userId, owner.id),
    eq(order.orderType, "b2b"),
    isNotNull(order.warehouseId),
    eq(orderReturn.requestedByBuyer, true),
  )!;
}

function sellerOf(row: { warehouseId: string | null; shopId: string | null }) {
  return row.warehouseId ?? row.shopId ?? "";
}

async function partyNames(ids: string[]) {
  const names = new Map<string, { name: string; phone: string | null }>();
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return names;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      shopName: user.shopName,
      warehouseName: user.warehouseName,
      phone: user.phoneNumber,
    })
    .from(user)
    .where(inArray(user.id, unique));
  for (const row of rows) {
    names.set(row.id, {
      name: row.warehouseName || row.shopName || row.name,
      phone: row.phone ?? null,
    });
  }
  return names;
}

export function returnNumber(id: number, createdAt: Date) {
  const day = dhakaDateString(createdAt).slice(2).replaceAll("-", "");
  return `RET-${day}-${String(id).padStart(5, "0")}`;
}

/**
 * A request the buyer withdrew is stored as rejected with this note; it
 * reads "Cancelled" so the seller doesn't take it for their own rejection.
 */
export const BUYER_CANCELLED_NOTE = "Cancelled by buyer";

function displayStatus(row: {
  status: string;
  adminNotes: string | null;
  settlement?: string | null;
}) {
  if (row.status === "rejected" && row.adminNotes === BUYER_CANCELLED_NOTE) {
    return "cancelled";
  }
  // Settled: the return is done, as Refunded or Adjusted. A consumer's is
  // settled when it is approved; a cancelled invoice has no settlement.
  if (
    (row.status === "collected" || row.status === "processed") &&
    row.settlement
  ) {
    return row.settlement === "adjust" ? "adjusted" : "refunded";
  }
  return row.status;
}

export async function listOwnerReturns(input: {
  owner: ReturnOwner;
  side: ReturnSide;
  search?: string;
}) {
  const rows = await db
    .select({
      id: orderReturn.id,
      createdAt: orderReturn.createdAt,
      status: orderReturn.status,
      returnType: orderReturn.returnType,
      totalAmount: orderReturn.totalAmount,
      items: orderReturn.items,
      reason: orderReturn.reason,
      adminNotes: orderReturn.adminNotes,
      settlement: orderReturn.settlement,
      requestedByBuyer: orderReturn.requestedByBuyer,
      invoiceId: orderReturn.invoiceId,
      referenceKind: orderReturn.referenceKind,
      orderNumber: order.orderNumber,
      buyerId: order.userId,
      warehouseId: order.warehouseId,
      shopId: order.shopId,
    })
    .from(orderReturn)
    .innerJoin(order, eq(order.id, orderReturn.orderId))
    .where(sideScope(input.side, input.owner))
    .orderBy(desc(orderReturn.createdAt))
    .limit(500);

  const invoiceIds = rows
    .map((row) => row.invoiceId)
    .filter((id): id is number => id != null);
  const invoices = invoiceIds.length
    ? await db.query.invoice.findMany({
        where: (table, { inArray: within }) => within(table.id, invoiceIds),
        columns: { id: true, invoiceNumber: true },
      })
    : [];
  const invoiceNumbers = new Map(
    invoices.map((row) => [row.id, row.invoiceNumber]),
  );
  const names = await partyNames(
    rows.map((row) => (input.side === "sales" ? row.buyerId : sellerOf(row))),
  );

  const term = input.search?.trim().toLowerCase();
  return rows
    .map((row) => {
      const party =
        names.get(input.side === "sales" ? row.buyerId : sellerOf(row)) ?? null;
      return {
        id: row.id,
        returnNumber: returnNumber(row.id, row.createdAt),
        // A buyer return made from an order shows the order; one with no
        // reference says so (client rules case 5).
        invoiceNumber: row.invoiceId
          ? (invoiceNumbers.get(row.invoiceId) ?? "—")
          : row.referenceKind === "order"
            ? row.orderNumber
            : row.referenceKind === "none"
              ? "No reference"
              : "—",
        orderNumber: row.orderNumber,
        party: party?.name ?? "Unknown",
        partyPhone: party?.phone ?? null,
        // Product lines, like Item on the Purchase Order list.
        itemCount: (row.items ?? []).length,
        quantity: (row.items ?? []).reduce(
          (sum, item) => sum + (Number(item.quantity) || 0),
          0,
        ),
        amount: Number(row.totalAmount) || 0,
        status: displayStatus(row),
        returnType: row.returnType,
        reason: row.reason,
        requestedByBuyer: row.requestedByBuyer,
        createdAt: row.createdAt,
        // Searchable by product too (client: "Wholesaler / Product / PO ID").
        productNames: (row.items ?? []).map((item) => item.productName),
      };
    })
    .filter(
      (row) =>
        !term ||
        [
          row.returnNumber,
          row.invoiceNumber,
          row.orderNumber,
          row.party,
          ...row.productNames,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
    );
}

export async function getOwnerReturnDetail(input: {
  owner: ReturnOwner;
  returnId: number;
}) {
  const row = await db.query.orderReturn.findFirst({
    where: eq(orderReturn.id, input.returnId),
    with: {
      order: true,
      invoice: {
        with: {
          items: {
            // Type, Product Code, unit and the ordered quantity, shown on
            // a phone (client mobile document 2026-12-18).
            with: {
              orderItem: {
                columns: {
                  productSize: true,
                  quantity: true,
                  modifiedQty: true,
                  quantityUnit: true,
                  cylinderSaleMode: true,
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
        },
      },
    },
  });
  const parent = row?.order;
  const side: ReturnSide | null = !parent
    ? null
    : (
          input.owner.kind === "warehouse"
            ? parent.warehouseId === input.owner.id &&
              parent.orderType === "b2b"
            : parent.shopId === input.owner.id && parent.orderType === "b2c"
        )
      ? "sales"
      : parent.userId === input.owner.id && parent.orderType === "b2b"
        ? "purchase"
        : null;
  if (!row || !parent || !side) {
    throw new ORPCError("NOT_FOUND", { message: "Return not found" });
  }

  const names = await partyNames([
    parent.userId,
    sellerOf(parent),
    row.processedBy ?? "",
  ]);
  const inv = row.invoice;
  // A buyer's return request covers only the lines and quantities asked
  // for; a cancelled invoice (Cancel Order / Cancel Invoice) covers all of it.
  const wholeInvoice = !!inv && !row.requestedByBuyer;
  const invoiceLineByItem = new Map(
    (inv?.items ?? []).map((line) => [line.orderItemId, line]),
  );
  const lines = wholeInvoice
    ? inv.items.map((line) => {
        const codeLine = {
          cylinderSaleMode: line.orderItem?.cylinderSaleMode,
          product: line.product,
          variant: line.variant,
        };
        return {
          product: line.productName,
          variant: orderLineSize(line as never) ?? "—",
          saleType: orderLineSaleType(codeLine),
          productCode: orderLineProductCode(codeLine),
          unit: line.orderItem?.quantityUnit ?? null,
          ordered: line.orderItem
            ? (line.orderItem.modifiedQty ?? line.orderItem.quantity)
            : null,
          quantity: line.quantity,
          rate: Number(line.unitPrice) || 0,
          value: Number(line.lineTotal) || 0,
        };
      })
    : (row.items ?? []).map((item) => {
        const line = invoiceLineByItem.get(item.orderItemId);
        const codeLine = line
          ? {
              cylinderSaleMode: line.orderItem?.cylinderSaleMode,
              product: line.product,
              variant: line.variant,
            }
          : null;
        return {
          product: item.productName,
          variant: line ? (orderLineSize(line as never) ?? "—") : "—",
          saleType: codeLine ? orderLineSaleType(codeLine) : null,
          productCode: codeLine
            ? orderLineProductCode(codeLine)
            : (item.productCode ?? null),
          unit: line?.orderItem?.quantityUnit ?? null,
          ordered: line ? line.quantity : null,
          quantity: Number(item.quantity) || 0,
          rate: Number(item.unitPrice) || 0,
          value: (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0),
        };
      });
  const num = (value: unknown) => Number(value ?? 0) || 0;

  return {
    id: row.id,
    side,
    returnNumber: returnNumber(row.id, row.createdAt),
    status: displayStatus(row),
    requestedByBuyer: row.requestedByBuyer,
    returnType: row.returnType,
    reason: row.reason,
    notes: row.notes,
    attachments: row.attachments ?? [],
    refundNote: row.adminNotes,
    settlement: row.settlement,
    settlementAmount: row.settlementAmount == null ? null : num(row.settlementAmount),
    // The buyer's own Return Ref and Date from Create Return (client
    // return.pdf); a seller-made return has neither.
    returnRef: row.requestedByBuyer ? (row.returnRef ?? null) : null,
    returnDate: row.requestedByBuyer ? (row.returnDate ?? null) : null,
    // What the return refers to: its invoice, order or "No reference".
    reference: inv
      ? inv.invoiceNumber
      : row.referenceKind === "none"
        ? "No reference"
        : parent.orderNumber,
    createdAt: row.createdAt,
    processedAt: row.processedAt,
    processedBy: row.processedBy
      ? (names.get(row.processedBy)?.name ?? null)
      : null,
    orderId: parent.id,
    // A no-reference return hangs on the latest order; it isn't its ref.
    orderNumber: row.referenceKind === "none" ? null : parent.orderNumber,
    customer: names.get(parent.userId) ?? { name: "Unknown", phone: null },
    supplier: sellerOf(parent)
      ? (names.get(sellerOf(parent)) ?? { name: "Unknown", phone: null })
      : { name: "Bikalpo", phone: null },
    invoice: inv
      ? {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          createdAt: inv.createdAt,
          fulfillmentMode: inv.fulfillmentMode,
          paid: num(inv.paidAmount),
        }
      : null,
    lines,
    amounts: wholeInvoice
      ? {
          subtotal: num(inv.subtotal),
          discount: num(inv.discountAmount),
          vat: num(inv.taxAmount),
          delivery: num(inv.deliveryCharge),
          other: num(inv.otherCharge),
          total: num(inv.grandTotal),
        }
      : {
          subtotal: num(row.totalAmount),
          discount: 0,
          vat: 0,
          delivery: 0,
          other: 0,
          total: num(row.totalAmount),
        },
  };
}
