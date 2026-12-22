import { db } from "@bikalpo-project/db";
import {
  deliveryGroupInvoice,
  estimate,
  invoice,
  invoiceItem,
  user,
  warehouseDueCollection,
  warehousePosPayment,
  warehousePosSale,
  warehousePosSaleItem,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, sum } from "drizzle-orm";
import {
  orderLineProductCode,
  orderLineSaleType,
  orderLineSize,
} from "../routers/helpers/product-codes";
import { saleCustomerCode, saleLocation, salePaymentLabel } from "./sale-info";

/**
 * The Sales View of one sale. The wholesaler and the retailer share it, so
 * both portals show the same details in the same layout (user 2026-12-23).
 */

export type SaleOwner = { kind: "warehouse" | "shop"; id: string };
export type SaleKind = "pos" | "invoice";

type PaymentHistoryRow = {
  date: Date;
  method: string;
  /** Negative when a voided sale gave the money back. */
  amount: string;
  reference: string | null;
};

export function toNumber(value: string | number | null | undefined) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toMoney(value: string | number | null | undefined) {
  return toNumber(value).toFixed(2);
}

export function formatMethod(method: string | null | undefined) {
  if (!method) return "Not recorded";
  const normalized = method.replace(/_/g, " ");
  if (normalized === "cash on delivery") return "Cash";
  if (normalized === "bank transfer") return "Bank";
  if (normalized === "online") return "Online Payment";
  if (normalized === "bkash") return "bKash";
  return normalized.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function getOrderSourceLabel(source: string) {
  if (source === "salesman") return "Salesman";
  if (source === "pre_order") return "Pre-order";
  return "Order";
}

export function getSaleStatus(
  status: string,
  due: number,
): { status: "completed" | "due" | "cancelled"; label: string } {
  if (status === "cancelled")
    return { status: "cancelled", label: "Cancelled" };
  if (due > 0) return { status: "due", label: "Due" };
  return { status: "completed", label: "Completed" };
}

/**
 * What an order invoice was paid: the amounts collected on it, or all of it
 * when it was marked collected without an amount.
 */
export function orderInvoicePaid(
  total: number,
  paymentStatus: string,
  collected: number,
) {
  if (collected <= 0 && ["collected", "settled"].includes(paymentStatus)) {
    return total;
  }
  return collected;
}

/** Money collected per invoice, by the rider or as a due collection. */
export async function invoiceCollectedAmounts(invoiceIds: number[]) {
  const collected = new Map<number, number>();
  if (invoiceIds.length === 0) return collected;
  const [deliveries, dues] = await Promise.all([
    db
      .select({
        invoiceId: deliveryGroupInvoice.invoiceId,
        amount: sum(deliveryGroupInvoice.amountCollected),
      })
      .from(deliveryGroupInvoice)
      .where(inArray(deliveryGroupInvoice.invoiceId, invoiceIds))
      .groupBy(deliveryGroupInvoice.invoiceId),
    db
      .select({
        invoiceId: warehouseDueCollection.invoiceId,
        amount: sum(warehouseDueCollection.amount),
      })
      .from(warehouseDueCollection)
      .where(inArray(warehouseDueCollection.invoiceId, invoiceIds))
      .groupBy(warehouseDueCollection.invoiceId),
  ]);
  for (const row of [...deliveries, ...dues]) {
    collected.set(
      row.invoiceId,
      (collected.get(row.invoiceId) ?? 0) + toNumber(row.amount),
    );
  }
  return collected;
}

/** The product and variant parts a line's Product ID, Type and size need. */
const lineCodeColumns = {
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
} as const;

/** "Bengal · 12 KG cylinder" → "12KG", for a line whose variant is gone. */
function sizeFromLabel(label: string) {
  const match = label.match(/(\d+(?:\.\d+)?)\s*([a-z]+)/i);
  return match ? `${match[1]}${match[2]?.toUpperCase()}` : label;
}

export function getSaleDetail(
  owner: SaleOwner,
  input: { kind: SaleKind; id: number },
) {
  return input.kind === "pos"
    ? posSaleDetail(owner, input.id)
    : orderInvoiceDetail(owner, input.id);
}

async function posSaleDetail(owner: SaleOwner, saleId: number) {
  const sale = await db.query.warehousePosSale.findFirst({
    where: and(
      eq(warehousePosSale.id, saleId),
      eq(
        owner.kind === "warehouse"
          ? warehousePosSale.warehouseId
          : warehousePosSale.shopId,
        owner.id,
      ),
    ),
    with: {
      items: { orderBy: [warehousePosSaleItem.id], with: lineCodeColumns },
      payments: { orderBy: [desc(warehousePosPayment.paidAt)] },
      customer: {
        columns: {
          id: true,
          isDefault: true,
          linkedUserId: true,
          address: true,
        },
      },
    },
  });
  if (!sale) throw new ORPCError("NOT_FOUND", { message: "Sale not found" });

  const cancelled = sale.status === "cancelled";
  const due = cancelled ? 0 : toNumber(sale.due);
  const status = getSaleStatus(sale.status, due);

  return {
    kind: "pos" as SaleKind,
    basic: {
      invoiceNumber: sale.invoiceNo,
      customerName: sale.customerName,
      customerCode: await saleCustomerCode({ posCustomer: sale.customer }),
      phone: sale.customerPhone,
      location: saleLocation([sale.customerAddress ?? sale.customer?.address]),
      // A POS sale has no order: the Reference typed at the till.
      reference:
        sale.payments.find((payment) => payment.transactionRef)
          ?.transactionRef ?? null,
      payment: salePaymentLabel(
        toNumber(sale.total),
        toNumber(sale.paid),
        formatMethod(sale.paymentMethod),
      ),
      salesType: "POS",
      salesman: null as string | null,
      date: sale.createdAt,
    },
    items: sale.items.map((item) => {
      const line = {
        cylinderSaleMode: item.saleMode,
        product: item.product,
        variant: item.variant,
      };
      return {
        product: item.productName,
        saleType: orderLineSaleType(line),
        productCode:
          orderLineProductCode(line) ??
          item.product?.coreProduct?.catalogCode ??
          null,
        unit: item.unitLabel as string | null,
        variant:
          (item.variant ? orderLineSize({ variant: item.variant }) : null) ??
          sizeFromLabel(item.variantLabel),
        quantity: toNumber(item.quantity).toLocaleString("en-BD"),
        price: toMoney(item.unitPrice),
        total: toMoney(item.lineTotal),
      };
    }),
    payment: {
      subtotal: toMoney(sale.subtotal),
      discount: toMoney(sale.discount),
      vat: toMoney(sale.tax),
      delivery: toMoney(sale.deliveryCharge),
      other: "0.00",
      total: toMoney(sale.total),
      paid: toMoney(sale.paid),
      due: toMoney(due),
    },
    paymentHistory: sale.payments.map((payment): PaymentHistoryRow => {
      const reversal = payment.entryType === "reversal";
      return {
        date: payment.paidAt,
        method: reversal
          ? `${formatMethod(payment.paymentMethod)} (returned)`
          : formatMethod(payment.paymentMethod),
        amount: toMoney(
          reversal ? -toNumber(payment.amount) : toNumber(payment.amount),
        ),
        reference: payment.transactionRef,
      };
    }),
    source: {
      source: "POS",
      sourceId: `POS-${sale.id}`,
      orderId: null as string | null,
      estimateRef: null as string | null,
    },
    /** Why a cancelled POS sale was voided. */
    cancelReason: cancelled ? sale.voidReason : null,
    status: status.label,
    statusKey: status.status,
  };
}

async function orderInvoiceDetail(
  owner: SaleOwner,
  invoiceId: number,
): ReturnType<typeof posSaleDetail> {
  const invoiceData = await db.query.invoice.findFirst({
    where: eq(invoice.id, invoiceId),
    with: {
      items: {
        orderBy: [invoiceItem.id],
        // The variant size, Product Code and New/Exchange, as the PO
        // detail shows them (client mobile document 2026-12-18).
        with: {
          orderItem: {
            columns: {
              productSize: true,
              quantityUnit: true,
              cylinderSaleMode: true,
            },
          },
          ...lineCodeColumns,
        },
      },
      order: true,
      customer: {
        columns: { id: true, name: true, phoneNumber: true, shopName: true },
      },
    },
  });

  const orderData = invoiceData?.order;
  // A shop sells on consumer orders only: on a b2b order it is the buyer.
  const owned =
    owner.kind === "warehouse"
      ? orderData?.warehouseId === owner.id
      : orderData?.shopId === owner.id && orderData.orderType === "b2c";
  if (!invoiceData || !orderData || !owned) {
    throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
  }

  const [payments, estimateData, dueCollections] = await Promise.all([
    db
      .select({
        method: deliveryGroupInvoice.paymentMethod,
        amount: deliveryGroupInvoice.amountCollected,
        transactionId: deliveryGroupInvoice.transactionId,
        paidAt: deliveryGroupInvoice.deliveredAt,
        createdAt: deliveryGroupInvoice.createdAt,
      })
      .from(deliveryGroupInvoice)
      .where(eq(deliveryGroupInvoice.invoiceId, invoiceData.id)),
    db
      .select({
        estimateNumber: estimate.estimateNumber,
        salesmanName: user.name,
      })
      .from(estimate)
      .leftJoin(user, eq(estimate.salesmanId, user.id))
      .where(eq(estimate.convertedOrderId, invoiceData.orderId))
      .limit(1),
    db
      .select({
        amount: warehouseDueCollection.amount,
        paymentMethod: warehouseDueCollection.paymentMethod,
        transactionRef: warehouseDueCollection.transactionRef,
        collectedAt: warehouseDueCollection.collectedAt,
      })
      .from(warehouseDueCollection)
      .where(eq(warehouseDueCollection.invoiceId, invoiceData.id)),
  ]);

  const paymentHistory: PaymentHistoryRow[] = [
    ...payments.map((payment) => ({
      date: payment.paidAt ?? payment.createdAt,
      method: formatMethod(payment.method),
      amount: toMoney(payment.amount),
      reference: payment.transactionId,
    })),
    ...dueCollections.map((collection) => ({
      date: collection.collectedAt,
      method: formatMethod(collection.paymentMethod),
      amount: toMoney(collection.amount),
      reference: collection.transactionRef,
    })),
  ].filter((payment) => toNumber(payment.amount) > 0);

  const total = toNumber(invoiceData.grandTotal);
  const collected = paymentHistory.reduce(
    (running, payment) => running + toNumber(payment.amount),
    0,
  );
  const paid = orderInvoicePaid(total, invoiceData.paymentStatus, collected);
  if (collected <= 0 && paid > 0) {
    paymentHistory.push({
      date:
        invoiceData.deliveredAt ??
        invoiceData.updatedAt ??
        invoiceData.createdAt,
      method: formatMethod(orderData.paymentMethod),
      amount: toMoney(total),
      reference: null,
    });
  }

  const due = Math.max(0, total - paid);
  const status = getSaleStatus(orderData.status, due);
  const estimateInfo = estimateData[0];
  const customer = invoiceData.customer;
  // The retailer's list names the person the order was delivered to.
  const buyer =
    owner.kind === "warehouse"
      ? {
          name: customer?.shopName || customer?.name || orderData.shippingName,
          phone: customer?.phoneNumber || orderData.shippingPhone,
        }
      : {
          name: orderData.shippingName || customer?.name || "—",
          phone: orderData.shippingPhone || customer?.phoneNumber || null,
        };

  return {
    kind: "invoice",
    basic: {
      invoiceNumber: invoiceData.invoiceNumber,
      customerName: buyer.name,
      customerCode: await saleCustomerCode({
        userId: customer?.id ?? orderData.userId,
      }),
      phone: buyer.phone,
      location: saleLocation([orderData.shippingArea, orderData.shippingCity]),
      reference: orderData.orderNumber,
      payment: salePaymentLabel(total, paid, paymentHistory[0]?.method ?? null),
      salesType: getOrderSourceLabel(orderData.orderSource),
      salesman: estimateInfo?.salesmanName ?? null,
      date: invoiceData.createdAt,
    },
    items: invoiceData.items.map((item) => {
      const line = {
        cylinderSaleMode: item.orderItem?.cylinderSaleMode,
        product: item.product,
        variant: item.variant,
      };
      return {
        product: item.productName,
        saleType: orderLineSaleType(line),
        productCode: orderLineProductCode(line),
        unit: item.orderItem?.quantityUnit ?? null,
        variant:
          orderLineSize({
            productSize: item.orderItem?.productSize,
            variant: item.variant,
          }) ?? "N/A",
        quantity: item.quantity.toLocaleString("en-BD"),
        price: toMoney(item.unitPrice),
        total: toMoney(item.lineTotal),
      };
    }),
    payment: {
      subtotal: toMoney(invoiceData.subtotal),
      discount: toMoney(invoiceData.discountAmount),
      // Subtotal → Total as on the PO detail (client 2026-12-18).
      vat: toMoney(invoiceData.taxAmount),
      delivery: toMoney(
        toNumber(invoiceData.deliveryCharge) +
          toNumber(invoiceData.shippingCharge),
      ),
      other: toMoney(invoiceData.otherCharge),
      total: toMoney(invoiceData.grandTotal),
      paid: toMoney(paid),
      due: toMoney(due),
    },
    paymentHistory,
    source: {
      source: getOrderSourceLabel(orderData.orderSource),
      sourceId: orderData.orderNumber,
      orderId: orderData.orderNumber,
      estimateRef: estimateInfo?.estimateNumber ?? null,
    },
    cancelReason: null,
    status: status.label,
    statusKey: status.status,
  };
}
