import { describe, expect, it } from "bun:test";
import { purchaseOrderRows } from "./purchase-order-rows";

const lines = [
  { id: 157, productName: "Omera", quantity: 9, unitPrice: "3200" },
  { id: 158, productName: "Petromax", quantity: 3, unitPrice: "1750" },
];

describe("purchase order rows", () => {
  it("keeps an order without invoices under its order number", () => {
    const rows = purchaseOrderRows([
      {
        id: 1,
        orderNumber: "ORD-261202-00125",
        status: "pending",
        total: "34050",
        items: lines,
        invoices: [],
      },
    ]);
    expect(rows.map((r) => [r.poId, r.orderRef, r.status])).toEqual([
      ["ORD-261202-00125", null, "pending"],
    ]);
  });

  it("shows one row per invoice, with the order as reference", () => {
    const rows = purchaseOrderRows([
      {
        id: 1,
        orderNumber: "ORD-261202-00125",
        status: "processing",
        total: "34050",
        items: lines,
        invoices: [
          {
            id: 6,
            invoiceNumber: "INV-261202-1-00125",
            grandTotal: "19500",
            deliveryStatus: "delivered",
            items: [
              { orderItemId: 158, productName: "Petromax", quantity: 2 },
              { orderItemId: 157, productName: "Omera", quantity: 5 },
            ],
          },
          {
            id: 7,
            invoiceNumber: "INV-261202-2-00125",
            grandTotal: "8150",
            deliveryStatus: "not_assigned",
            items: [
              { orderItemId: 158, productName: "Petromax", quantity: 1 },
              { orderItemId: 157, productName: "Omera", quantity: 2 },
            ],
          },
        ],
      },
    ]);
    expect(rows.map((r) => [r.poId, r.orderRef, r.status, r.amount])).toEqual([
      ["INV-261202-1-00125", "ORD-261202-00125", "delivered", 19500],
      ["INV-261202-2-00125", "ORD-261202-00125", "invoiced", 8150],
      // Two Omera are not invoiced yet.
      ["ORD-261202-00125", null, "confirmed", 6400],
    ]);
    expect(rows[2]?.items.map((i) => [i.id, i.quantity])).toEqual([[157, 2]]);
  });

  it("drops the remainder once the order is closed", () => {
    const rows = purchaseOrderRows([
      {
        id: 1,
        orderNumber: "ORD-261202-00125",
        status: "delivered",
        total: "1750",
        items: [lines[1]!],
        invoices: [
          {
            id: 6,
            invoiceNumber: "INV-261202-1-00125",
            grandTotal: "1750",
            deliveryStatus: "delivered",
            items: [{ orderItemId: 158, productName: "Petromax", quantity: 1 }],
          },
        ],
      },
    ]);
    expect(rows.map((r) => r.poId)).toEqual(["INV-261202-1-00125"]);
  });
});
