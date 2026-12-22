import { resolveShopPortalActor } from "@bikalpo-project/auth/shop-staff-access";
import { db } from "@bikalpo-project/db";
import {
  invoice,
  purchase,
  sellerApplication,
  user,
  warehouseApplication,
  warehousePosSale,
} from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  protectedProcedure,
  shopOrWarehousePermissionProcedure,
} from "../index";
import { shopSessionUser } from "../shop-portal-scope";
import {
  orderLineProductCode,
  orderLineSaleType,
  orderLineSize,
} from "./helpers/product-codes";
import { manualPurchaseScope } from "./purchase";

/** The client's note line holds at most 50 characters (review 2026-12-12). */
const NOTE_LIMIT = 50;

const toNumber = (value: string | number | null | undefined) =>
  Number(value || 0);

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash_on_delivery: "COD",
  cod: "COD",
  cash: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  card: "Card",
  bank: "Bank",
  bank_transfer: "Bank",
  mobile_banking: "Mobile Banking",
  credit: "Credit",
  online: "Online",
};

function paymentMethodLabel(method: string | null | undefined) {
  if (!method) return null;
  return (
    PAYMENT_METHOD_LABELS[method] ??
    method.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  );
}

/**
 * "Product Name - Type/Brand - Size", e.g. "LPG Cylinder - Exchange - 12KG" or
 * "Mug Dal - ACI - 2KG" (client's invoice, 2026-12-12; hyphens 2026-12-17): the Type when the product
 * is sold as New/Exchange, otherwise the brand.
 */
function lineTitle(parts: {
  name: string;
  saleType: string | null;
  brand: string | null;
  size: string | null;
}) {
  const name = parts.name.trim();
  const middle = parts.saleType ?? parts.brand?.trim() ?? null;
  // Skip a brand the product name already starts with or contains.
  const showMiddle =
    middle && !name.toLowerCase().includes(middle.toLowerCase());
  // "Bashundhara LPG Cylinder - Exchange - 12KG", hyphens as on the
  // client's POS invoice (sample no. 3, 2026-12-17).
  return [name, showMiddle ? middle : null, parts.size]
    .filter(Boolean)
    .join(" - ");
}

async function sellerCode(sellerId: string) {
  const [warehouse] = await db
    .select({ code: warehouseApplication.applicationNumber })
    .from(warehouseApplication)
    .where(eq(warehouseApplication.userId, sellerId))
    .orderBy(desc(warehouseApplication.createdAt))
    .limit(1);
  if (warehouse?.code) return warehouse.code;
  const [shop] = await db
    .select({ code: sellerApplication.applicationNumber })
    .from(sellerApplication)
    .where(eq(sellerApplication.userId, sellerId))
    .orderBy(desc(sellerApplication.createdAt))
    .limit(1);
  return shop?.code ?? null;
}


/** The order's % charges, for labels such as "Tax 10%". */
function rateLabels(
  rates: { discount?: number; vat?: number } | null | undefined,
): { discount: number | null; tax: number | null } {
  return { discount: rates?.discount ?? null, tax: rates?.vat ?? null };
}

export const invoiceDocumentRouter = {
  /**
   * One invoice in the client's printable layout (review 2026-12-12): seller
   * and code, invoice number with a QR code, the customer block (no customer
   * ID), product rows, totals, the delivery note and the footer. Open to the
   * seller, the buyer and admins.
   */
  get: protectedProcedure
    .route({
      method: "POST",
      path: "/invoice-document",
      tags: ["Invoices"],
      summary: "Printable invoice for its seller, buyer or an admin",
    })
    .input(z.object({ invoiceId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const viewer = context.session.user;
      const record = await db.query.invoice.findFirst({
        where: eq(invoice.id, input.invoiceId),
        with: {
          order: true,
          items: {
            with: {
              orderItem: {
                columns: { cylinderSaleMode: true, productSize: true },
              },
              product: {
                columns: { name: true },
                with: {
                  brand: { columns: { name: true } },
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
                with: {
                  sourceVariantOption: {
                    columns: { skuCode: true, name: true, definition: true },
                  },
                  brand: { columns: { name: true } },
                },
              },
            },
          },
        },
      });
      if (!record?.order) {
        throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
      }
      const order = record.order;

      // The seller, the buyer (or their shop staff) and admins may open it.
      const viewerIds = new Set<string>([viewer.id]);
      const shopPortal = resolveShopPortalActor(shopSessionUser(viewer));
      if (shopPortal) viewerIds.add(shopPortal.shopId);
      const parties = [
        order.userId,
        order.shopId,
        order.warehouseId,
        record.customerId,
      ].filter((id): id is string => Boolean(id));
      if (viewer.role !== "admin" && !parties.some((id) => viewerIds.has(id))) {
        throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
      }

      const sellerId = order.warehouseId ?? order.shopId;
      const [seller] = sellerId
        ? await db
            .select({
              name: user.name,
              warehouseName: user.warehouseName,
              shopName: user.shopName,
            })
            .from(user)
            .where(eq(user.id, sellerId))
            .limit(1)
        : [];

      const location = [
        order.shippingAddress,
        order.shippingArea,
        order.shippingCity,
      ]
        .map((part) => part?.trim())
        .filter(Boolean)
        // The address often already ends with the area or city.
        .filter((part, index, all) =>
          index === 0
            ? true
            : !all[0]?.toLowerCase().includes(part!.toLowerCase()),
        )
        .join(", ");

      const note = (record.customerNotes ?? order.customerNote ?? "").trim();
      const due = toNumber(record.dueAmount);
      // discountAmount is the whole discount: offer, coupon and reward are
      // already inside it, so each part is taken out of it, never added.
      const productDiscount = toNumber(record.productDiscount);
      const otherDiscount = toNumber(record.discountAmount) - productDiscount;

      return {
        invoiceNumber: record.invoiceNumber,
        createdAt: record.createdAt,
        seller: {
          name:
            seller?.warehouseName ||
            seller?.shopName ||
            seller?.name ||
            "Bikalpo",
          code: sellerId ? await sellerCode(sellerId) : null,
        },
        customer: {
          name:
            record.billedName ||
            order.invoiceName ||
            order.shippingName ||
            "Customer",
          location: location || null,
          phone:
            record.billedPhone || order.invoicePhone || order.shippingPhone,
          due,
          paid: due <= 0,
          paymentMethod: paymentMethodLabel(order.paymentMethod),
        },
        items: record.items.map((item) => {
          const line = {
            cylinderSaleMode: item.orderItem?.cylinderSaleMode ?? null,
            productSize: item.orderItem?.productSize ?? null,
            product: item.product,
            variant: item.variant,
          };
          return {
            id: item.id,
            // The 13-digit Product ID only; never the old SKU (2026-12-14).
            sku: orderLineProductCode(line),
            title: lineTitle({
              name: item.productName,
              saleType: orderLineSaleType(line),
              brand:
                item.variant?.brand?.name ?? item.product?.brand?.name ?? null,
              size: orderLineSize(line),
            }),
            quantity: item.quantity,
            unitPrice: toNumber(item.unitPrice),
            lineTotal: toNumber(item.lineTotal),
          };
        }),
        totals: {
          subtotal: toNumber(record.subtotal),
          productDiscount,
          otherDiscount,
          tax: toNumber(record.taxAmount),
          deliveryCharge: toNumber(record.deliveryCharge),
          shippingCharge: toNumber(record.shippingCharge),
          otherCharge: toNumber(record.otherCharge),
          grandTotal: toNumber(record.grandTotal),
          paid: toNumber(record.paidAmount),
          // Percentages the wholesaler entered (client invoice 2026-12-15
          // shows "Tax 10%", "Discount 5%"); a fixed amount has none.
          rates: rateLabels(order.chargeRates),
        },
        note: note ? note.slice(0, NOTE_LIMIT) : null,
        deliveryDate: record.expectedDeliveryAt ?? null,
      };
    }),
  /**
   * A manual purchase's bill in the same printable layout, opened from the
   * supplier's Payment History (client 2026-12-14): the supplier as the
   * seller, the shop or wholesaler as the buyer, 13-digit Product IDs, and
   * Paid and Balance Due as they stand now.
   */
  getManualPurchase: shopOrWarehousePermissionProcedure(
    "shop_purchase_orders",
    "view",
    "purchase",
  )
    .route({
      method: "POST",
      path: "/invoice-document/manual-purchase",
      tags: ["Invoices"],
      summary: "Printable bill for a manual purchase",
    })
    .input(z.object({ purchaseId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const scope = manualPurchaseScope(context.session.user);
      const record = await db.query.purchase.findFirst({
        where: and(
          eq(purchase.id, input.purchaseId),
          eq(purchase.warehouseId, scope.ownerId),
          eq(purchase.ownerType, scope.ownerType),
        ),
        with: {
          supplier: true,
          items: {
            orderBy: (item) => [asc(item.id)],
            with: {
              variant: {
                with: {
                  sourceVariantOption: true,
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
                },
              },
            },
          },
        },
      });
      if (!record) {
        throw new ORPCError("NOT_FOUND", { message: "Bill not found" });
      }

      const [buyer] = await db
        .select({
          name: user.name,
          shopName: user.shopName,
          warehouseName: user.warehouseName,
          shopAddress: user.shopAddress,
          warehouseAddress: user.warehouseAddress,
          phone: user.phoneNumber,
        })
        .from(user)
        .where(eq(user.id, scope.ownerId))
        .limit(1);

      const subtotal = toNumber(record.subtotal);
      const discount = toNumber(record.discount);
      const tax = toNumber(record.vatAmount);
      const transport = toNumber(record.transportCost);
      const grandTotal = toNumber(record.total);
      const paid = toNumber(record.paidAmount);
      const due = toNumber(record.dueAmount);
      // Charges added in the purchase form beyond VAT and transport.
      const otherCharge =
        Math.round((grandTotal - subtotal + discount - tax - transport) * 100) /
        100;
      const supplierRecord = record.supplier;
      const note = (record.note ?? "").trim();

      return {
        invoiceNumber: record.supplierInvoiceNo || record.purchaseNumber,
        createdAt: record.createdAt,
        seller: {
          name: supplierRecord?.company || supplierRecord?.name || "Supplier",
          code: supplierRecord?.phone ?? null,
        },
        customer: {
          name:
            buyer?.shopName || buyer?.warehouseName || buyer?.name || "Buyer",
          location:
            (buyer?.shopAddress || buyer?.warehouseAddress || "").trim() ||
            null,
          phone: buyer?.phone ?? "",
          due,
          paid: due <= 0,
          paymentMethod: paymentMethodLabel(record.paymentMethod),
        },
        items: record.items.map(({ variant, ...item }) => {
          const line = {
            cylinderSaleMode: record.entryMode,
            product: variant?.product ?? null,
            variant,
          };
          return {
            id: item.id,
            sku: orderLineProductCode(line),
            title: lineTitle({
              name: item.productName,
              saleType: orderLineSaleType(line),
              brand: item.brandName,
              size: orderLineSize({ productSize: item.sizeLabel, variant }),
            }),
            quantity: toNumber(item.quantity),
            unitPrice: toNumber(item.unitCost),
            lineTotal: toNumber(item.totalCost),
          };
        }),
        totals: {
          subtotal,
          productDiscount: 0,
          otherDiscount: discount,
          tax,
          deliveryCharge: transport,
          shippingCharge: 0,
          otherCharge: otherCharge > 0 ? otherCharge : 0,
          grandTotal,
          paid,
          rates: rateLabels(null),
        },
        note: note ? note.slice(0, NOTE_LIMIT) : null,
        deliveryDate: null as Date | null,
      };
    }),
  /**
   * A POS sale's receipt in the same printable layout, so customer invoices
   * open the same way from POS as from online orders (client 2026-12-12).
   * Open to the shop or wholesaler that made the sale, and admins.
   */
  getPosSale: protectedProcedure
    .route({
      method: "POST",
      path: "/invoice-document/pos-sale",
      tags: ["Invoices"],
      summary: "Printable invoice for a POS sale",
    })
    .input(z.object({ saleId: z.number().int().positive() }))
    .handler(async ({ context, input }) => {
      const viewer = context.session.user;
      const sale = await db.query.warehousePosSale.findFirst({
        where: eq(warehousePosSale.id, input.saleId),
        with: {
          items: {
            orderBy: (item) => [asc(item.id)],
            with: {
              // What the 13-digit Product ID is built from.
              variant: {
                with: {
                  sourceVariantOption: true,
                  brand: { columns: { name: true } },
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
                },
              },
            },
          },
        },
      });
      if (!sale) {
        throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
      }

      const viewerIds = new Set<string>([viewer.id]);
      const shopPortal = resolveShopPortalActor(shopSessionUser(viewer));
      if (shopPortal) viewerIds.add(shopPortal.shopId);
      const sellerId = sale.warehouseId ?? sale.shopId;
      if (viewer.role !== "admin" && !(sellerId && viewerIds.has(sellerId))) {
        throw new ORPCError("NOT_FOUND", { message: "Invoice not found" });
      }

      const [seller] = sellerId
        ? await db
            .select({
              name: user.name,
              warehouseName: user.warehouseName,
              shopName: user.shopName,
            })
            .from(user)
            .where(eq(user.id, sellerId))
            .limit(1)
        : [];
      const due = toNumber(sale.due);
      const note = (sale.note ?? "").trim();

      return {
        invoiceNumber: sale.invoiceNo,
        createdAt: sale.createdAt,
        seller: {
          name:
            seller?.warehouseName ||
            seller?.shopName ||
            seller?.name ||
            "Bikalpo",
          code: sellerId ? await sellerCode(sellerId) : null,
        },
        customer: {
          name: sale.customerName || "Customer",
          location: sale.customerAddress?.trim() || null,
          phone: sale.customerPhone ?? "",
          due,
          paid: due <= 0,
          paymentMethod: paymentMethodLabel(sale.paymentMethod),
        },
        items: sale.items.map((item) => {
          // POS lines are New or Exchange since item 18 (2026-12-21), so a
          // POS invoice reads like an order invoice: "Name - Exchange - 12KG".
          const line = {
            cylinderSaleMode: item.saleMode,
            productSize: null,
            product: item.variant?.product ?? null,
            variant: item.variant,
          };
          return {
            id: item.id,
            sku: orderLineProductCode(line),
            title: lineTitle({
              name: item.productName,
              saleType: orderLineSaleType(line),
              brand: item.variant?.brand?.name ?? null,
              size:
                orderLineSize({ variant: item.variant }) ??
                item.variantLabel.trim(),
            }),
            quantity: toNumber(item.quantity),
            unitPrice: toNumber(item.unitPrice),
            lineTotal: toNumber(item.lineTotal),
          };
        }),
        totals: {
          subtotal: toNumber(sale.subtotal),
          productDiscount: 0,
          otherDiscount: toNumber(sale.discount),
          tax: toNumber(sale.tax),
          deliveryCharge: toNumber(sale.deliveryCharge),
          shippingCharge: 0,
          otherCharge: 0,
          grandTotal: toNumber(sale.total),
          paid: toNumber(sale.paid),
          rates: rateLabels(null),
        },
        note: note ? note.slice(0, NOTE_LIMIT) : null,
        deliveryDate: null as Date | null,
      };
    }),
};
