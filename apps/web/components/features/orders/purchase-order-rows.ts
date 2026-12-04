/**
 * Rows of the retailer's Purchase Orders list. A PO number is the
 * wholesaler's invoice number (client, 2026-12): an order with invoices shows
 * one row per invoice, with the order number as its reference. Whatever is
 * not invoiced yet stays as a row under the order number, so a partly
 * invoiced order loses nothing from the list.
 */

type OrderLine = {
  id: number;
  productName?: string | null;
  productImage?: string | null;
  quantity: number;
  modifiedQty?: number | null;
  unitPrice?: string | number | null;
  modifiedUnitPrice?: string | number | null;
  [key: string]: unknown;
};

type InvoiceLine = {
  orderItemId: number | null;
  productName: string;
  productImage?: string | null;
  quantity: number;
};

export type PurchaseOrderLike = {
  id: number;
  orderNumber: string;
  status: string;
  total: string | number;
  items?: OrderLine[] | null;
  invoices?:
    | {
        id: number;
        invoiceNumber: string;
        grandTotal: string | number;
        deliveryStatus: string;
        items?: InvoiceLine[] | null;
      }[]
    | null;
};

export type PurchaseOrderRow<O extends PurchaseOrderLike> = {
  key: string;
  order: O;
  poId: string;
  /** The order number, shown under an invoice's PO number. */
  orderRef: string | null;
  items: OrderLine[];
  amount: number;
  status: string;
};

const CLOSED_STATUSES = new Set(["cancelled", "delivered", "returned"]);

function orderedQty(line: OrderLine) {
  return Number(line.modifiedQty ?? line.quantity) || 0;
}

function orderedPrice(line: OrderLine) {
  return Number(line.modifiedUnitPrice ?? line.unitPrice) || 0;
}

/** Invoice status for the list: Invoiced, then In Delivery, then Received. */
export function invoiceRowStatus(orderStatus: string, deliveryStatus: string) {
  if (orderStatus === "cancelled") return "cancelled";
  if (deliveryStatus === "delivered") return "delivered";
  if (deliveryStatus === "out_for_delivery") return "processing";
  return "invoiced";
}

export function purchaseOrderRows<O extends PurchaseOrderLike>(
  orders: O[],
): PurchaseOrderRow<O>[] {
  return orders.flatMap((order) => {
    const orderLines = order.items ?? [];
    const invoices = order.invoices ?? [];

    if (invoices.length === 0) {
      return [
        {
          key: `order-${order.id}`,
          order,
          poId: order.orderNumber,
          orderRef: null,
          items: orderLines,
          amount: Number(order.total) || 0,
          status: order.status,
        },
      ];
    }

    const invoicedQty = new Map<number, number>();
    const rows: PurchaseOrderRow<O>[] = invoices.map((invoice) => {
      const items = (invoice.items ?? []).map((line) => {
        if (line.orderItemId !== null) {
          invoicedQty.set(
            line.orderItemId,
            (invoicedQty.get(line.orderItemId) ?? 0) + line.quantity,
          );
        }
        const orderLine = orderLines.find(
          (item) => item.id === line.orderItemId,
        );
        return {
          ...orderLine,
          id: orderLine?.id ?? -1,
          productName: line.productName,
          productImage: line.productImage ?? orderLine?.productImage ?? null,
          quantity: line.quantity,
          modifiedQty: null,
        };
      });
      return {
        key: `invoice-${invoice.id}`,
        order,
        poId: invoice.invoiceNumber,
        orderRef: order.orderNumber,
        items,
        amount: Number(invoice.grandTotal) || 0,
        status: invoiceRowStatus(order.status, invoice.deliveryStatus),
      };
    });

    if (!CLOSED_STATUSES.has(order.status)) {
      const remaining = orderLines
        .map((line) => ({
          ...line,
          quantity: orderedQty(line) - (invoicedQty.get(line.id) ?? 0),
          modifiedQty: null,
        }))
        .filter((line) => line.quantity > 0);
      if (remaining.length > 0) {
        const byId = new Map(orderLines.map((line) => [line.id, line]));
        rows.push({
          key: `order-${order.id}`,
          order,
          poId: order.orderNumber,
          orderRef: null,
          items: remaining,
          amount: remaining.reduce((sum, line) => {
            const source = byId.get(line.id);
            return sum + line.quantity * (source ? orderedPrice(source) : 0);
          }, 0),
          status: "confirmed",
        });
      }
    }

    return rows;
  });
}
