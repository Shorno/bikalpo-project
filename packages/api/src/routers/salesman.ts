import { db } from "@bikalpo-project/db";
import { customerAssignment, estimate, estimateItem, inventory, order, shopWarehouseConnection, user, warehouseWarehouseConnection } from "@bikalpo-project/db/schema";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, notInArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import { adminProcedure, salesmanProcedure } from "../index";
import { localDateStamp } from "../utils/date";
import { estimateProductLabel, isLpgProduct } from "./helpers/estimate-lines";
import { estimateTotals } from "./helpers/estimate-pricing";
import { warehouseVariantAllowsCylinderExchange } from "./helpers/warehouse-cylinder-exchange";
import {
    orderLineProductCode,
    orderLineSaleType,
    orderLineSize,
} from "./helpers/product-codes";

// Validation schemas
const salesmanIdSchema = z.object({
    id: z.string(),
});

const assignCustomersSchema = z.object({
    salesmanId: z.string(),
    customerIds: z.array(z.string()).min(1, "At least one customer required"),
});

const unassignCustomerSchema = z.object({
    salesmanId: z.string(),
    customerId: z.string(),
});

const upcomingOrdersSchema = z.object({
    limit: z.number().optional().default(50),
});

export const estimateCatalogSchema = z.object({
    search: z.string().optional(),
    productTypeId: z.number().int().positive().optional(),
    coreProductId: z.number().int().positive().optional(),
    categoryId: z.number().int().positive().optional(),
    subCategoryId: z.number().int().positive().optional(),
});

const estimateLineInputSchema = z.object({
    variantId: z.number().int().positive(),
    quantity: z.number().int().min(1),
    /** LPG New/Exchange (client 2026-12-14). Other products are always New. */
    cylinderSaleMode: z.enum(["new", "exchange"]).default("new"),
});

/**
 * Fields added for the 2026-12-14 estimate layout. All optional, so the sales
 * panel's form keeps working unchanged.
 */
const estimateEntryFields = {
    /** The discount as a % (discountPercent) or a Taka amount (discountAmount). */
    discountType: z.enum(["percent", "amount"]).optional(),
    discountAmount: z.number().min(0).optional(),
    /** VAT / Tax in Taka, added after the discount. */
    vat: z.number().min(0).optional(),
    attachmentUrl: z.string().url().max(2048).nullable().optional(),
    attachmentName: z.string().max(255).nullable().optional(),
    /** Save Draft keeps the estimate unsent; Confirm sends it (or Pending above 5%). */
    asDraft: z.boolean().optional(),
};

export const writeEstimateSchema = z.object({
    customerIds: z.array(z.string()).min(1, "At least one customer required"),
    items: z.array(estimateLineInputSchema).min(1, "At least one item required"),
    discountPercent: z.number().min(0).max(100).default(0),
    notes: z.string().nullable().optional(),
    validUntil: z.coerce.date().nullable().optional(),
    ...estimateEntryFields,
});

export const updateSalesmanEstimateSchema = z.object({
    id: z.number(),
    customerIds: z.array(z.string()).min(1).max(1).optional(),
    customerId: z.string().optional(),
    items: z.array(estimateLineInputSchema).min(1).optional(),
    discountPercent: z.number().min(0).max(100).optional(),
    validUntil: z.coerce.date().nullable().optional(),
    notes: z.string().nullable().optional(),
    ...estimateEntryFields,
});

type AssignedShopType = "retailer" | "warehouse";

type AssignedShopSource = {
    id: string;
    customerType: AssignedShopType;
    connectionId: number;
    displayName: string;
    contactName: string;
    email: string;
    phoneNumber: string | null;
    address: string | null;
    locationLat: string | null;
    locationLng: string | null;
    shopName: string | null;
    warehouseName: string | null;
    ownerName: string | null;
    image: string | null;
    connectedAt: Date | null;
    lastOrderedAt: Date | null;
    assignedAt: Date;
    createdAt: Date;
};

type ResolvedEstimateLine = {
    variantId: number;
    productId: number;
    productName: string;
    productImage: string | null;
    productSize: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    cylinderSaleMode: "new" | "exchange";
    newUnitPrice: number;
    exchangeCreditAmount: number;
};

function toNumber(value: string | number | null | undefined): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function toMoney(value: number): string {
    return Math.max(0, value).toFixed(2);
}

function formatPackLabel(variant: {
    packWeightKg?: string | null;
    weightKg?: string | null;
    unitLabel?: string | null;
    packType?: string | null;
    packagingType?: string | null;
}) {
    const weight = toNumber(variant.packWeightKg || variant.weightKg);
    const unit = variant.unitLabel || "Unit";
    const packType = variant.packType || variant.packagingType || "";

    if (weight > 0) {
        const formattedWeight = Number.isInteger(weight) ? String(weight) : String(weight);
        return [formattedWeight, unit, packType].filter(Boolean).join(" ");
    }

    return [unit, packType].filter(Boolean).join(" ") || "Variant";
}

async function ensureAssignedCustomers({
    warehouseId,
    salesmanId,
    customerIds,
}: {
    warehouseId: string;
    /** Null when the seller makes the estimate itself: any connected customer. */
    salesmanId: string | null;
    customerIds: string[];
}) {
    const assignedShops = await getAssignedShopSources({ warehouseId, salesmanId });
    const assignedIds = new Set(assignedShops.map((shop) => shop.id));
    const missingId = customerIds.find((customerId) => !assignedIds.has(customerId));

    if (missingId) {
        throw new ORPCError("FORBIDDEN", {
            message: salesmanId
                ? "One or more selected customers are not assigned to you"
                : "One or more selected customers are not connected to your store",
        });
    }
}

async function resolveEstimateLines({
    warehouseId,
    items,
}: {
    warehouseId: string;
    items: Array<z.infer<typeof estimateLineInputSchema>>;
}) {
    // One line per variant and New/Exchange; stock is checked across both.
    const quantityByLine = new Map<
        string,
        { variantId: number; mode: "new" | "exchange"; quantity: number }
    >();
    const quantityByVariant = new Map<number, number>();
    for (const item of items) {
        const mode = item.cylinderSaleMode ?? "new";
        const key = `${item.variantId}:${mode}`;
        const existing = quantityByLine.get(key);
        quantityByLine.set(key, {
            variantId: item.variantId,
            mode,
            quantity: (existing?.quantity ?? 0) + item.quantity,
        });
        quantityByVariant.set(
            item.variantId,
            (quantityByVariant.get(item.variantId) ?? 0) + item.quantity,
        );
    }

    const variantIds = Array.from(quantityByVariant.keys());
    const stockRows = await db.query.inventory.findMany({
        where: and(
            eq(inventory.ownerType, "warehouse"),
            eq(inventory.ownerId, warehouseId),
            inArray(inventory.variantId, variantIds),
        ),
        columns: {
            variantId: true,
            availableQty: true,
            retailPrice: true,
        },
        with: {
            variant: {
                columns: {
                    id: true,
                    sku: true,
                    unitLabel: true,
                    price: true,
                    weightKg: true,
                    packWeightKg: true,
                    packType: true,
                    packagingType: true,
                    exchangeEnabled: true,
                    exchangeCreditAmount: true,
                    brandId: true,
                    sourceVariantOptionId: true,
                },
                with: {
                    brand: {
                        columns: {
                            name: true,
                        },
                    },
                    product: {
                        columns: {
                            id: true,
                            name: true,
                            image: true,
                            size: true,
                        },
                        with: {
                            coreProduct: {
                                columns: {
                                    name: true,
                                    image: true,
                                    catalogCode: true,
                                },
                            },
                            category: {
                                columns: { id: true },
                                with: { type: { columns: { family: true } } },
                            },
                        },
                    },
                },
            },
        },
    });

    const stockByVariant = new Map(stockRows.map((row) => [row.variantId, row]));
    for (const [variantId, quantity] of quantityByVariant) {
        const stock = stockByVariant.get(variantId);
        if (!stock?.variant?.product) {
            throw new ORPCError("BAD_REQUEST", {
                message: `Variant ${variantId} is not available in this warehouse`,
            });
        }
        const availableQty = toNumber(stock.availableQty);
        if (availableQty < quantity) {
            throw new ORPCError("BAD_REQUEST", {
                message: `Insufficient stock for ${stock.variant.product.name}. Available ${availableQty}, requested ${quantity}`,
            });
        }
    }

    const lines: ResolvedEstimateLine[] = [];
    for (const { variantId, mode, quantity } of quantityByLine.values()) {
        const stock = stockByVariant.get(variantId)!;
        const variant = stock.variant!;
        const product = variant.product!;

        // Exchange only for an LPG product whose variant allows it, priced as
        // the New price less the exchange credit (same rule as B2B orders).
        const exchangeAllowed =
            isLpgProduct(product) && warehouseVariantAllowsCylinderExchange(variant);
        if (mode === "exchange" && !exchangeAllowed) {
            throw new ORPCError("BAD_REQUEST", {
                message: `${product.name} is not sold as Exchange`,
            });
        }
        const newUnitPrice =
            toNumber(stock.retailPrice) > 0
                ? toNumber(stock.retailPrice)
                : toNumber(variant.price);
        const exchangeCreditAmount =
            mode === "exchange" ? toNumber(variant.exchangeCreditAmount) : 0;
        const unitPrice = Math.max(0, newUnitPrice - exchangeCreditAmount);
        const productSize = formatPackLabel(variant);

        lines.push({
            variantId,
            productId: product.id,
            productName: estimateProductLabel(product, variant, product.name),
            productImage: product.coreProduct?.image || product.image || null,
            productSize,
            quantity,
            unitPrice,
            totalPrice: unitPrice * quantity,
            cylinderSaleMode: mode,
            newUnitPrice,
            exchangeCreditAmount,
        });
    }

    return lines;
}

function getWarehouseSalesmanIds(context: { session: { user: unknown } }) {
    const sessionUser = context.session.user as {
        id: string;
        warehouseId?: string | null;
    };

    if (!sessionUser.warehouseId) {
        throw new ORPCError("FORBIDDEN", {
            message: "Warehouse sales access required",
        });
    }

    return {
        salesmanId: sessionUser.id,
        warehouseId: sessionUser.warehouseId,
    };
}

export async function getAssignedShopSources({
    warehouseId,
    salesmanId,
    customerId,
}: {
    warehouseId: string;
    /** Null = the seller itself: every actively connected customer. */
    salesmanId: string | null;
    customerId?: string;
}) {
    if (!salesmanId) {
        return getConnectedCustomerSources({ warehouseId, customerId });
    }

    const assignmentConditions: SQL[] = [
        eq(customerAssignment.warehouseId, warehouseId),
        eq(customerAssignment.salesmanId, salesmanId),
    ];

    if (customerId) {
        assignmentConditions.push(eq(customerAssignment.customerId, customerId));
    }

    const [retailerShops, buyerWarehouses] = await Promise.all([
        db
            .select({
                id: user.id,
                customerType: sql<AssignedShopType>`'retailer'`,
                connectionId: shopWarehouseConnection.id,
                displayName: sql<string>`COALESCE(${user.shopName}, ${user.name})`,
                contactName: user.name,
                email: user.email,
                phoneNumber: user.phoneNumber,
                address: user.shopAddress,
                locationLat: user.shopLat,
                locationLng: user.shopLng,
                shopName: user.shopName,
                warehouseName: sql<string | null>`NULL`,
                ownerName: user.ownerName,
                image: user.image,
                connectedAt: shopWarehouseConnection.connectedAt,
                lastOrderedAt: shopWarehouseConnection.lastOrderedAt,
                assignedAt: customerAssignment.assignedAt,
                createdAt: user.createdAt,
            })
            .from(customerAssignment)
            .innerJoin(
                shopWarehouseConnection,
                and(
                    eq(customerAssignment.customerId, shopWarehouseConnection.shopId),
                    eq(customerAssignment.warehouseId, shopWarehouseConnection.warehouseId),
                    eq(shopWarehouseConnection.status, "active"),
                ),
            )
            .innerJoin(user, eq(shopWarehouseConnection.shopId, user.id))
            .where(and(...assignmentConditions)),
        db
            .select({
                id: user.id,
                customerType: sql<AssignedShopType>`'warehouse'`,
                connectionId: warehouseWarehouseConnection.id,
                displayName: sql<string>`COALESCE(${user.warehouseName}, ${user.name})`,
                contactName: user.name,
                email: user.email,
                phoneNumber: user.phoneNumber,
                address: user.warehouseAddress,
                locationLat: user.warehouseLat,
                locationLng: user.warehouseLng,
                shopName: sql<string | null>`NULL`,
                warehouseName: user.warehouseName,
                ownerName: user.ownerName,
                image: user.image,
                connectedAt: warehouseWarehouseConnection.connectedAt,
                lastOrderedAt: warehouseWarehouseConnection.lastOrderedAt,
                assignedAt: customerAssignment.assignedAt,
                createdAt: user.createdAt,
            })
            .from(customerAssignment)
            .innerJoin(
                warehouseWarehouseConnection,
                and(
                    eq(
                        customerAssignment.customerId,
                        warehouseWarehouseConnection.buyerWarehouseId,
                    ),
                    eq(
                        customerAssignment.warehouseId,
                        warehouseWarehouseConnection.supplierWarehouseId,
                    ),
                    eq(warehouseWarehouseConnection.status, "active"),
                ),
            )
            .innerJoin(user, eq(warehouseWarehouseConnection.buyerWarehouseId, user.id))
            .where(and(...assignmentConditions)),
    ]);

    return ([...retailerShops, ...buyerWarehouses] as AssignedShopSource[]).sort(
        (left, right) => right.assignedAt.getTime() - left.assignedAt.getTime(),
    );
}

/**
 * The seller's own customer list for estimates when no salesman is involved:
 * every retailer and wholesaler with an active connection to this warehouse.
 * Same shape as the salesman's assigned list; "assignedAt" is when they
 * connected.
 */
async function getConnectedCustomerSources({
    warehouseId,
    customerId,
}: {
    warehouseId: string;
    customerId?: string;
}) {
    const [retailerShops, buyerWarehouses] = await Promise.all([
        db
            .select({
                id: user.id,
                customerType: sql<AssignedShopType>`'retailer'`,
                connectionId: shopWarehouseConnection.id,
                displayName: sql<string>`COALESCE(${user.shopName}, ${user.name})`,
                contactName: user.name,
                email: user.email,
                phoneNumber: user.phoneNumber,
                address: user.shopAddress,
                locationLat: user.shopLat,
                locationLng: user.shopLng,
                shopName: user.shopName,
                warehouseName: sql<string | null>`NULL`,
                ownerName: user.ownerName,
                image: user.image,
                connectedAt: shopWarehouseConnection.connectedAt,
                lastOrderedAt: shopWarehouseConnection.lastOrderedAt,
                assignedAt: sql<Date>`COALESCE(${shopWarehouseConnection.connectedAt}, ${shopWarehouseConnection.createdAt})`.mapWith((value) => new Date(value)),
                createdAt: user.createdAt,
            })
            .from(shopWarehouseConnection)
            .innerJoin(user, eq(shopWarehouseConnection.shopId, user.id))
            .where(
                and(
                    eq(shopWarehouseConnection.warehouseId, warehouseId),
                    eq(shopWarehouseConnection.status, "active"),
                    customerId ? eq(shopWarehouseConnection.shopId, customerId) : undefined,
                ),
            ),
        db
            .select({
                id: user.id,
                customerType: sql<AssignedShopType>`'warehouse'`,
                connectionId: warehouseWarehouseConnection.id,
                displayName: sql<string>`COALESCE(${user.warehouseName}, ${user.name})`,
                contactName: user.name,
                email: user.email,
                phoneNumber: user.phoneNumber,
                address: user.warehouseAddress,
                locationLat: user.warehouseLat,
                locationLng: user.warehouseLng,
                shopName: sql<string | null>`NULL`,
                warehouseName: user.warehouseName,
                ownerName: user.ownerName,
                image: user.image,
                connectedAt: warehouseWarehouseConnection.connectedAt,
                lastOrderedAt: warehouseWarehouseConnection.lastOrderedAt,
                assignedAt: sql<Date>`COALESCE(${warehouseWarehouseConnection.connectedAt}, ${warehouseWarehouseConnection.createdAt})`.mapWith((value) => new Date(value)),
                createdAt: user.createdAt,
            })
            .from(warehouseWarehouseConnection)
            .innerJoin(user, eq(warehouseWarehouseConnection.buyerWarehouseId, user.id))
            .where(
                and(
                    eq(warehouseWarehouseConnection.supplierWarehouseId, warehouseId),
                    eq(warehouseWarehouseConnection.status, "active"),
                    customerId
                        ? eq(warehouseWarehouseConnection.buyerWarehouseId, customerId)
                        : undefined,
                ),
            ),
    ]);

    return ([...retailerShops, ...buyerWarehouses] as AssignedShopSource[]).sort(
        (left, right) => right.assignedAt.getTime() - left.assignedAt.getTime(),
    );
}

const OVERDUE_DAYS = 30;

/**
 * Warnings the estimate form shows beside the picked customer (client
 * 2026-12-14): for now, money owed on an order billed over 30 days ago.
 */
function customerAlerts(oldestDueAt: string | null) {
    const alerts: string[] = [];
    if (oldestDueAt) {
        const days = Math.floor(
            (Date.now() - new Date(oldestDueAt).getTime()) / 86_400_000,
        );
        if (days > OVERDUE_DAYS) {
            alerts.push(`Due unpaid for ${days} days`);
        }
    }
    return alerts;
}

export async function enrichAssignedShopSources({
    sources,
    warehouseId,
    salesmanId,
}: {
    sources: AssignedShopSource[];
    warehouseId: string;
    salesmanId: string | null;
}) {
    if (sources.length === 0) return [];

    const customerIds = sources.map((source) => source.id);

    const [estimateStats, orderStats] = await Promise.all([
        db
            .select({
                customerId: estimate.customerId,
                totalEstimates: sql<number>`COUNT(*)::int`,
                lastEstimateDate: sql<Date | null>`MAX(${estimate.createdAt})`,
            })
            .from(estimate)
            .where(
                and(
                    salesmanId
                        ? eq(estimate.salesmanId, salesmanId)
                        : eq(estimate.warehouseId, warehouseId),
                    inArray(estimate.customerId, customerIds),
                ),
            )
            .groupBy(estimate.customerId),
        db
            .select({
                customerId: order.userId,
                totalOrders: sql<number>`COUNT(*)::int`,
                totalSpent: sql<string>`COALESCE(SUM(${order.total}::numeric), 0)::text`,
                pendingAmount: sql<string>`COALESCE(SUM(CASE WHEN ${order.paymentStatus} = 'pending' THEN ${order.total}::numeric ELSE 0 END), 0)::text`,
                // Owed once invoiced or delivered, as on the Customers pages.
                dueAmount: sql<string>`COALESCE(SUM(CASE WHEN ${order.status} IN ('partially_invoiced', 'invoiced', 'delivered') THEN ${order.dueAmount}::numeric ELSE 0 END), 0)::text`,
                oldestDueAt: sql<string | null>`MIN(CASE WHEN ${order.status} IN ('partially_invoiced', 'invoiced', 'delivered') AND ${order.dueAmount}::numeric > 0 THEN ${order.createdAt} END)::text`,
                lastOrderDate: sql<Date | null>`MAX(${order.createdAt})`,
            })
            .from(order)
            .where(
                and(
                    eq(order.warehouseId, warehouseId),
                    inArray(order.userId, customerIds),
                ),
            )
            .groupBy(order.userId),
    ]);

    const estimateStatsByCustomer = new Map(
        estimateStats.map((row) => [row.customerId, row]),
    );
    const orderStatsByCustomer = new Map(
        orderStats.map((row) => [row.customerId, row]),
    );

    return sources.map((source) => {
        const customerEstimateStats = estimateStatsByCustomer.get(source.id);
        const customerOrderStats = orderStatsByCustomer.get(source.id);
        const lastEstimateDate = customerEstimateStats?.lastEstimateDate ?? null;
        const lastOrderDate = customerOrderStats?.lastOrderDate ?? null;
        const lastActivityAt =
            lastEstimateDate && lastOrderDate
                ? lastEstimateDate > lastOrderDate
                    ? lastEstimateDate
                    : lastOrderDate
                : lastEstimateDate || lastOrderDate;

        return {
            ...source,
            name: source.contactName,
            totalEstimates: customerEstimateStats?.totalEstimates ?? 0,
            totalOrders: customerOrderStats?.totalOrders ?? 0,
            totalSpent: customerOrderStats?.totalSpent ?? "0",
            pendingAmount: customerOrderStats?.pendingAmount ?? "0",
            dueAmount: customerOrderStats?.dueAmount ?? "0",
            alerts: customerAlerts(customerOrderStats?.oldestDueAt ?? null),
            lastActivityAt,
        };
    });
}

/** Stocked variants a warehouse can put on an estimate (salesman or seller). */
export async function loadEstimateCatalog(
    warehouseId: string,
    input: z.infer<typeof estimateCatalogSchema>,
) {
    const search = input.search?.trim().toLowerCase();

    const rows = await db.query.inventory.findMany({
        where: and(
            eq(inventory.ownerType, "warehouse"),
            eq(inventory.ownerId, warehouseId),
            sql`CAST(${inventory.availableQty} AS numeric) > 0`,
        ),
        columns: {
            id: true,
            variantId: true,
            availableQty: true,
            retailPrice: true,
        },
        with: {
            variant: {
                columns: {
                    id: true,
                    sku: true,
                    unitLabel: true,
                    price: true,
                    weightKg: true,
                    packWeightKg: true,
                    packType: true,
                    packagingType: true,
                    // For the 13-digit Product Code (client 2026-12-13).
                    brandId: true,
                    exchangeEnabled: true,
                    exchangeCreditAmount: true,
                    sourceVariantOptionId: true,
                },
                with: {
                    sourceVariantOption: {
                        columns: { skuCode: true, name: true, definition: true },
                    },
                    brand: {
                        columns: {
                            id: true,
                            name: true,
                        },
                    },
                    product: {
                        columns: {
                            id: true,
                            name: true,
                            image: true,
                            categoryId: true,
                            subCategoryId: true,
                            coreProductId: true,
                        },
                        with: {
                            category: {
                                columns: {
                                    id: true,
                                    name: true,
                                    typeId: true,
                                },
                                with: {
                                    type: {
                                        columns: {
                                            id: true,
                                            name: true,
                                            family: true,
                                        },
                                    },
                                },
                            },
                            subCategory: {
                                columns: {
                                    id: true,
                                    name: true,
                                    categoryId: true,
                                },
                            },
                            coreProduct: {
                                columns: {
                                    id: true,
                                    name: true,
                                    image: true,
                                    categoryId: true,
                                    subCategoryId: true,
                                    catalogCode: true,
                                },
                            },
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
    });

    const mappedCatalog = rows
        .map((row) => {
            const variant = row.variant;
            const product = variant?.product;
            if (!variant || !product) return null;

            const variantLabel = formatPackLabel(variant);
            const typeId = product.category?.typeId ?? null;
            const typeName = product.category?.type?.name ?? null;
            const categoryId = product.category?.id ?? product.categoryId ?? null;
            const categoryName = product.category?.name ?? null;
            const subCategoryId =
                product.subCategory?.id ?? product.subCategoryId ?? null;
            const subCategoryName = product.subCategory?.name ?? null;
            const coreProductId =
                product.coreProduct?.id ?? product.coreProductId ?? null;
            const coreProductName = product.coreProduct?.name ?? null;
            const nameParts = [
                coreProductName || product.name,
                variant.brand?.name,
                variantLabel,
            ].filter(Boolean);
            const displayName = nameParts.join(" - ");
            // "Product - Brand", New/Exchange for LPG, the short size and the
            // 13-digit Product ID (client 2026-12-13). An estimate becomes a
            // New order, so an LPG line is New.
            const line = { product, variant };
            const productLabel = estimateProductLabel(
                product,
                variant,
                displayName,
            );
            const saleType = isLpgProduct(product)
                ? orderLineSaleType(line)
                : null;
            const sizeLabel = orderLineSize({ variant });
            const productCode = orderLineProductCode(line);
            // New / Exchange (client 2026-12-14): Exchange only for an LPG
            // product whose variant allows it, at the New price less the
            // exchange credit, with its own Product ID.
            const newPrice =
                toNumber(row.retailPrice) > 0
                    ? toNumber(row.retailPrice)
                    : toNumber(variant.price);
            const exchangeAllowed =
                isLpgProduct(product) &&
                warehouseVariantAllowsCylinderExchange(variant);
            const exchangePrice = exchangeAllowed
                ? Math.max(0, newPrice - toNumber(variant.exchangeCreditAmount))
                : null;
            const exchangeProductCode = exchangeAllowed
                ? orderLineProductCode({ ...line, cylinderSaleMode: "exchange" })
                : null;
            const haystack = [
                productCode,
                displayName,
                product.name,
                coreProductName,
                typeName,
                categoryName,
                subCategoryName,
                variant.brand?.name,
                variant.sku,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return {
                inventoryId: row.id,
                variantId: row.variantId,
                productId: product.id,
                name: displayName,
                productName: coreProductName || product.name,
                brandName: variant.brand?.name ?? null,
                variantLabel,
                sku: variant.sku,
                productCode,
                productLabel,
                saleType,
                sizeLabel,
                image: product.coreProduct?.image || product.image,
                availableQty: toNumber(row.availableQty),
                unitPrice: newPrice,
                isLpg: isLpgProduct(product),
                exchangeAllowed,
                newPrice,
                exchangePrice,
                exchangeProductCode,
                typeId,
                typeName,
                categoryId,
                categoryName,
                subCategoryId,
                subCategoryName,
                coreProductId,
                coreProductName,
                searchText: haystack,
            };
        });
    const catalog = mappedCatalog.filter(
        (item): item is NonNullable<(typeof mappedCatalog)[number]> =>
            item !== null,
    );

    const matchesSearch = (item: NonNullable<(typeof catalog)[number]>) =>
        !search || item.searchText.includes(search);
    const matchesSelectedFilters = (
        item: NonNullable<(typeof catalog)[number]>,
    ) => {
        if (input.productTypeId && item.typeId !== input.productTypeId)
            return false;
        if (input.coreProductId && item.coreProductId !== input.coreProductId)
            return false;
        if (input.categoryId && item.categoryId !== input.categoryId)
            return false;
        if (input.subCategoryId && item.subCategoryId !== input.subCategoryId)
            return false;
        return true;
    };

    const searchRows = catalog.filter(matchesSearch);
    const products = searchRows
        .filter(matchesSelectedFilters)
        .map(({ searchText: _searchText, ...item }) => item);

    const sortByName = <T extends { name: string }>(items: T[]) =>
        items.sort((left, right) => left.name.localeCompare(right.name));

    const typeOptions = new Map<number, { id: number; name: string }>();
    const categoryOptions = new Map<
        number,
        { id: number; name: string; typeId: number | null }
    >();
    const subCategoryOptions = new Map<
        number,
        { id: number; name: string; categoryId: number }
    >();
    const coreProductOptions = new Map<
        number,
        {
            id: number;
            name: string;
            typeId: number | null;
            categoryId: number | null;
            subCategoryId: number | null;
        }
    >();

    for (const item of searchRows) {
        if (item.typeId && item.typeName) {
            typeOptions.set(item.typeId, {
                id: item.typeId,
                name: item.typeName,
            });
        }

        const categoryMatches =
            (!input.productTypeId || item.typeId === input.productTypeId) &&
            (!input.coreProductId ||
                item.coreProductId === input.coreProductId);
        if (categoryMatches && item.categoryId && item.categoryName) {
            categoryOptions.set(item.categoryId, {
                id: item.categoryId,
                name: item.categoryName,
                typeId: item.typeId,
            });
        }

        const subCategoryMatches =
            categoryMatches &&
            (!input.categoryId || item.categoryId === input.categoryId);
        if (
            subCategoryMatches &&
            item.subCategoryId &&
            item.subCategoryName &&
            item.categoryId
        ) {
            subCategoryOptions.set(item.subCategoryId, {
                id: item.subCategoryId,
                name: item.subCategoryName,
                categoryId: item.categoryId,
            });
        }

        const coreProductMatches =
            (!input.productTypeId || item.typeId === input.productTypeId) &&
            (!input.categoryId || item.categoryId === input.categoryId) &&
            (!input.subCategoryId ||
                item.subCategoryId === input.subCategoryId);
        if (
            coreProductMatches &&
            item.coreProductId &&
            (item.coreProductName || item.productName)
        ) {
            coreProductOptions.set(item.coreProductId, {
                id: item.coreProductId,
                name: item.coreProductName || item.productName,
                typeId: item.typeId,
                categoryId: item.categoryId,
                subCategoryId: item.subCategoryId,
            });
        }
    }

    return {
        products,
        filterOptions: {
            types: sortByName(Array.from(typeOptions.values())),
            coreProducts: sortByName(
                Array.from(coreProductOptions.values()),
            ),
            categories: sortByName(Array.from(categoryOptions.values())),
            subCategories: sortByName(
                Array.from(subCategoryOptions.values()),
            ),
        },
    };
}

/** Estimate line rows, with the New/Exchange snapshot the order copies. */
function estimateItemRows(estimateId: number, lines: ResolvedEstimateLine[]) {
    return lines.map((item) => ({
        estimateId,
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productName,
        productImage: item.productImage,
        productSize: item.productSize,
        quantity: item.quantity,
        unitPrice: toMoney(item.unitPrice),
        discount: "0",
        totalPrice: toMoney(item.totalPrice),
        cylinderSaleMode: item.cylinderSaleMode,
        newUnitPrice: toMoney(item.newUnitPrice),
        exchangeCreditAmount: toMoney(item.exchangeCreditAmount),
    }));
}

/**
 * Make one estimate per customer. A salesman passes his own id; the seller
 * making its own estimate passes salesmanId null. Either way, a discount
 * above 5% waits for the warehouse's approval (Pending), otherwise it goes
 * straight to the customer (Sent).
 */
export async function createEstimates({
    warehouseId,
    salesmanId,
    createdBy,
    input,
}: {
    warehouseId: string;
    salesmanId: string | null;
    createdBy: string;
    input: z.infer<typeof writeEstimateSchema>;
}) {
    const { customerIds, items, notes, validUntil } = input;

    await ensureAssignedCustomers({ warehouseId, salesmanId, customerIds });

    const resolvedLines = await resolveEstimateLines({ warehouseId, items });
    const subtotal = resolvedLines.reduce((sum, item) => sum + item.totalPrice, 0);
    const totals = estimateTotals({
        subtotal,
        discountType: input.discountType ?? "percent",
        discountPercent: input.discountPercent,
        discountAmount: input.discountAmount,
        vat: input.vat,
    });
    // Save Draft keeps it with the seller; Confirm sends it, or waits in
    // Pending for approval when the discount is above 5%.
    const status = input.asDraft
        ? "draft"
        : totals.needsApproval
          ? "pending"
          : "sent";
    const approvedAt = status === "sent" ? new Date() : null;
    const sentAt = status === "sent" ? new Date() : null;

    // Generate estimate number: EST-YYYYMMDD-XXXX
    const generateEstimateNumber = () => {
        const date = localDateStamp();
        const random = Math.random().toString(36).slice(2, 6).toUpperCase();
        return `EST-${date}-${random}`;
    };

    let createdCount = 0;
    const createdEstimates: number[] = [];

    await db.transaction(async (tx) => {
        for (const customerId of customerIds) {
            const estimateNumber = generateEstimateNumber();

            // Create estimate
            const [newEstimate] = await tx
                .insert(estimate)
                .values({
                    estimateNumber,
                    customerId,
                    salesmanId,
                    createdBy,
                    warehouseId,
                    subtotal: toMoney(subtotal),
                    discount: toMoney(totals.discountAmount),
                    discountPercent: totals.discountPercent.toFixed(2),
                    discountType: totals.discountType,
                    vat: toMoney(totals.vat),
                    total: toMoney(totals.total),
                    attachmentUrl: input.attachmentUrl ?? null,
                    attachmentName: input.attachmentUrl
                        ? (input.attachmentName ?? null)
                        : null,
                    status,
                    validUntil: validUntil ? validUntil.toISOString().split("T")[0] : null,
                    notes: notes || null,
                    approvedAt,
                    sentAt,
                })
                .returning();

            if (!newEstimate) {
                continue;
            }

            await tx
                .insert(estimateItem)
                .values(estimateItemRows(newEstimate.id, resolvedLines));
            createdEstimates.push(newEstimate.id);
            createdCount++;
        }
    });

    if (createdCount === 0) {
        throw new ORPCError("BAD_REQUEST", { message: "No estimates created. All specified customers were not found." });
    }

    const message = createdCount === 1
        ? "Estimate created successfully"
        : `${createdCount} estimates created successfully`;

    return { success: true, message, count: createdCount, estimateIds: createdEstimates };
}

/** Edit an estimate's customer, lines, discount, validity or notes. */
export async function updateEstimateRecord({
    warehouseId,
    salesmanId,
    input,
}: {
    warehouseId: string;
    salesmanId: string | null;
    input: z.infer<typeof updateSalesmanEstimateSchema>;
}) {

    const existingEstimate = await db.query.estimate.findFirst({
        where: eq(estimate.id, input.id),
        with: { items: true },
    });

    if (!existingEstimate) {
        throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
    }

    // A salesman edits his own estimates; the seller edits the ones it made
    // itself (no salesman) for its own warehouse.
    const ownsEstimate = salesmanId
        ? existingEstimate.salesmanId === salesmanId
        : existingEstimate.salesmanId === null &&
          existingEstimate.warehouseId === warehouseId;
    if (!ownsEstimate) {
        throw new ORPCError("FORBIDDEN", { message: "Not authorized to update this estimate" });
    }

    if (existingEstimate.status === "converted" || existingEstimate.status === "rejected") {
        throw new ORPCError("BAD_REQUEST", {
            message: "Cannot update converted or rejected estimates",
        });
    }

    if (
        existingEstimate.items.some((item) => item.variantId === null) &&
        !input.items
    ) {
        throw new ORPCError("BAD_REQUEST", {
            message: "Legacy estimates must be updated with warehouse-stock variants",
        });
    }

    const nextCustomerId = input.customerIds?.[0] ?? input.customerId;
    if (nextCustomerId) {
        await ensureAssignedCustomers({
            warehouseId,
            salesmanId,
            customerIds: [nextCustomerId],
        });
    }

    const resolvedLines = input.items
        ? await resolveEstimateLines({ warehouseId, items: input.items })
        : null;
    const subtotal = resolvedLines
        ? resolvedLines.reduce((sum, item) => sum + item.totalPrice, 0)
        : Number(existingEstimate.subtotal);
    // Fields left out keep their current value.
    const discountType = input.discountType ?? existingEstimate.discountType;
    const totals = estimateTotals({
        subtotal,
        discountType,
        discountPercent:
            input.discountPercent ?? Number(existingEstimate.discountPercent || 0),
        discountAmount:
            input.discountAmount ??
            (discountType === "amount" ? Number(existingEstimate.discount || 0) : 0),
        vat: input.vat ?? Number(existingEstimate.vat || 0),
    });
    const status = input.asDraft
        ? "draft"
        : totals.needsApproval
          ? "pending"
          : "sent";
    const now = new Date();

    const updateData: Record<string, unknown> = {
        warehouseId: existingEstimate.warehouseId ?? warehouseId,
        subtotal: toMoney(subtotal),
        discount: toMoney(totals.discountAmount),
        discountPercent: totals.discountPercent.toFixed(2),
        discountType: totals.discountType,
        vat: toMoney(totals.vat),
        total: toMoney(totals.total),
        status,
        approvedAt: status === "sent" ? (existingEstimate.approvedAt ?? now) : null,
        sentAt: status === "sent" ? (existingEstimate.sentAt ?? now) : null,
    };
    if (input.attachmentUrl !== undefined) {
        updateData.attachmentUrl = input.attachmentUrl;
        updateData.attachmentName = input.attachmentUrl
            ? (input.attachmentName ?? null)
            : null;
    }

    if (nextCustomerId) updateData.customerId = nextCustomerId;
    if (input.validUntil !== undefined) {
        updateData.validUntil = input.validUntil
            ? input.validUntil.toISOString().split("T")[0]
            : null;
    }
    if (input.notes !== undefined) updateData.notes = input.notes;

    if (resolvedLines) {
        await db.transaction(async (tx) => {
            await tx.update(estimate).set(updateData).where(eq(estimate.id, input.id));
            await tx.delete(estimateItem).where(eq(estimateItem.estimateId, input.id));
            await tx
                .insert(estimateItem)
                .values(estimateItemRows(input.id, resolvedLines));
        });
    } else {
        await db
            .update(estimate)
            .set(updateData)
            .where(eq(estimate.id, input.id));
    }

    return { success: true };
}

export const salesmanRouter = {
    /**
     * Get salesman stats for dashboard
     * REST: GET /salesmen/stats
     */
    getStats: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/stats",
            tags: ["Salesman"],
            summary: "Get salesman stats",
            description: "Get statistics for the logged-in salesman's dashboard",
        })
        .handler(async ({ context }) => {
            const userId = context.session.user.id;

            // Get current month dates
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // Get estimates stats
            const estimates = await db.query.estimate.findMany({
                where: eq(estimate.salesmanId, userId),
                columns: {
                    status: true,
                    total: true,
                    createdAt: true,
                },
            });

            // Calculate estimate stats
            const estimateStats = {
                total: estimates.length,
                draft: 0,
                sent: 0,
                approved: 0,
                rejected: 0,
                converted: 0,
                thisMonth: 0,
                today: 0,
                totalValue: 0,
                convertedValue: 0,
            };

            for (const est of estimates) {
                const statusKey = est.status as keyof typeof estimateStats;
                if (typeof estimateStats[statusKey] === 'number') {
                    (estimateStats[statusKey] as number)++;
                }
                estimateStats.totalValue += Number(est.total);

                if (est.status === "converted") {
                    estimateStats.convertedValue += Number(est.total);
                }

                if (est.createdAt >= startOfMonth) {
                    estimateStats.thisMonth++;
                }
                if (est.createdAt >= today) {
                    estimateStats.today++;
                }
            }

            // Calculate conversion rate
            const conversionRate =
                estimateStats.total > 0
                    ? Math.round((estimateStats.converted / estimateStats.total) * 100)
                    : 0;

            // Get recent estimates
            const recentEstimates = await db.query.estimate.findMany({
                where: eq(estimate.salesmanId, userId),
                with: {
                    customer: {
                        columns: {
                            id: true,
                            name: true,
                            shopName: true,
                            warehouseName: true,
                        },
                    },
                },
                orderBy: [desc(estimate.createdAt)],
                limit: 5,
            });

            return {
                stats: {
                    role: "salesman" as const,
                    estimates: estimateStats,
                    conversionRate,
                    recentEstimates,
                },
            };
        }),

    /**
     * Get upcoming orders for salesman's assigned customers
     * REST: GET /salesmen/upcoming-orders
     */
    getUpcomingOrders: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/upcoming-orders",
            tags: ["Salesman"],
            summary: "Get upcoming orders",
            description: "Get upcoming orders from the salesman's assigned customers",
        })
        .input(upcomingOrdersSchema)
        .handler(async ({ input, context }) => {
            const { salesmanId, warehouseId } = getWarehouseSalesmanIds(context);

            const assignedShops = await getAssignedShopSources({
                warehouseId,
                salesmanId,
            });
            const customerIds = assignedShops.map((shop) => shop.id);

            if (customerIds.length === 0) {
                return { orders: [] };
            }

            // Get orders with status confirmed or processing from assigned customers
            const ordersList = await db.query.order.findMany({
                where: and(
                    eq(order.warehouseId, warehouseId),
                    inArray(order.status, ["confirmed", "processing"]),
                    inArray(order.userId, customerIds)
                ),
                with: {
                    user: {
                        columns: {
                            id: true,
                            name: true,
                            shopName: true,
                            phoneNumber: true,
                        },
                    },
                },
                orderBy: [desc(order.createdAt)],
                limit: input.limit,
            });

            return { orders: ordersList };
        }),

    /**
     * Get assigned customers for the current salesman
     * REST: GET /salesmen/customers
     */
    getAssignedCustomers: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/customers",
            tags: ["Salesman"],
            summary: "Get assigned customers",
            description: "Get list of customers assigned to the logged-in salesman",
        })
        .handler(async ({ context }) => {
            const { salesmanId, warehouseId } = getWarehouseSalesmanIds(context);
            const assignedShops = await getAssignedShopSources({
                warehouseId,
                salesmanId,
            });
            const enrichedCustomers = await enrichAssignedShopSources({
                sources: assignedShops,
                warehouseId,
                salesmanId,
            });

            return { customers: enrichedCustomers };
        }),

    /**
     * Get estimate catalog from the salesman's registered warehouse stock.
     * REST: GET /salesmen/estimate-catalog
     */
    getEstimateCatalog: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/estimate-catalog",
            tags: ["Salesman"],
            summary: "Get warehouse stock catalog for estimates",
            description: "Get stocked variants available for salesman estimates",
        })
        .input(estimateCatalogSchema)
        .handler(async ({ context, input }) => {
            const { warehouseId } = getWarehouseSalesmanIds(context);
            return loadEstimateCatalog(warehouseId, input);
        }),

    /**
     * Get customer details with order and estimate history
     * REST: GET /salesmen/customers/:id
     */
    getCustomerDetails: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/customers/{id}",
            tags: ["Salesman"],
            summary: "Get customer details",
            description: "Get detailed customer information with order and estimate history",
        })
        .input(z.object({ id: z.string() }))
        .handler(async ({ context, input }) => {
            const { salesmanId, warehouseId } = getWarehouseSalesmanIds(context);
            const [assignedShop] = await getAssignedShopSources({
                warehouseId,
                salesmanId,
                customerId: input.id,
            });

            if (!assignedShop) {
                throw new ORPCError("NOT_FOUND", {
                    message: "Shop not found or not assigned to you",
                });
            }

            const [enrichedShop] = await enrichAssignedShopSources({
                sources: [assignedShop],
                warehouseId,
                salesmanId,
            });

            if (!enrichedShop) {
                throw new ORPCError("NOT_FOUND", {
                    message: "Shop not found or not assigned to you",
                });
            }

            // Get customer estimates
            const customerEstimates = await db
                .select({
                    id: estimate.id,
                    estimateNumber: estimate.estimateNumber,
                    total: estimate.total,
                    status: estimate.status,
                    createdAt: estimate.createdAt,
                })
                .from(estimate)
                .where(
                    and(
                        eq(estimate.customerId, input.id),
                        eq(estimate.salesmanId, salesmanId),
                    ),
                )
                .orderBy(desc(estimate.createdAt));

            // Get customer orders
            const customerOrders = await db
                .select({
                    id: order.id,
                    orderNumber: order.orderNumber,
                    total: order.total,
                    status: order.status,
                    paymentStatus: order.paymentStatus,
                    createdAt: order.createdAt,
                })
                .from(order)
                .where(and(eq(order.userId, input.id), eq(order.warehouseId, warehouseId)))
                .orderBy(desc(order.createdAt));

            // Calculate stats
            const totalSpent = customerOrders.reduce(
                (sum, o) => sum + Number.parseFloat(o.total),
                0,
            );
            const pendingAmount = customerOrders
                .filter((o) => o.paymentStatus === "pending")
                .reduce((sum, o) => sum + Number.parseFloat(o.total), 0);

            return {
                customer: {
                    ...enrichedShop,
                    stats: {
                        totalEstimates: customerEstimates.length,
                        totalOrders: customerOrders.length,
                        totalSpent: totalSpent.toFixed(2),
                        pendingAmount: pendingAmount.toFixed(2),
                    },
                    estimates: customerEstimates,
                    orders: customerOrders,
                },
            };
        }),

    /**
     * Get all estimates for the current salesman
     * REST: GET /salesmen/estimates
     */
    getEstimates: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/estimates",
            tags: ["Salesman"],
            summary: "Get salesman estimates",
            description: "Get all estimates created by the logged-in salesman",
        })
        .input(z.object({ status: z.string().optional() }))
        .handler(async ({ context, input }) => {
            const userId = context.session.user.id;

            const conditions = [eq(estimate.salesmanId, userId)];

            if (input.status) {
                conditions.push(eq(estimate.status, input.status as typeof estimate.status.enumValues[number]));
            }

            const estimates = await db.query.estimate.findMany({
                where: conditions.length > 1 ? and(...conditions) : conditions[0],
                with: {
                    items: true,
                    customer: {
                        columns: {
                            id: true,
                            name: true,
                            email: true,
                            phoneNumber: true,
                            shopName: true,
                            warehouseName: true,
                        },
                    },
                },
                orderBy: [desc(estimate.createdAt)],
            });

            return { estimates };
        }),

    /**
     * Get estimate by ID
     * REST: GET /salesmen/estimates/:id
     */
    getEstimateById: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/estimates/{id}",
            tags: ["Salesman"],
            summary: "Get estimate by ID",
            description: "Get detailed estimate information by ID",
        })
        .input(z.object({ id: z.number() }))
        .handler(async ({ context, input }) => {
            const userId = context.session.user.id;

            const estimateData = await db.query.estimate.findFirst({
                where: eq(estimate.id, input.id),
                with: {
                    items: true,
                    customer: {
                        columns: {
                            id: true,
                            name: true,
                            email: true,
                            phoneNumber: true,
                            shopName: true,
                            warehouseName: true,
                        },
                    },
                    salesman: {
                        columns: {
                            id: true,
                            name: true,
                            email: true,
                        },
                    },
                },
            });

            if (!estimateData) {
                throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
            }

            // Check permissions - salesman can only see their own
            if (estimateData.salesmanId !== userId) {
                throw new ORPCError("FORBIDDEN", { message: "Not authorized to view this estimate" });
            }

            return { estimate: estimateData };
        }),

    /**
     * Create a new estimate
     * REST: POST /salesmen/estimates
     */
    createEstimate: salesmanProcedure
        .route({
            method: "POST",
            path: "/salesmen/estimates",
            tags: ["Salesman"],
            summary: "Create estimate",
            description: "Create a new estimate for one or more customers",
        })
        .input(writeEstimateSchema)
        .handler(async ({ context, input }) => {
            const { salesmanId, warehouseId } = getWarehouseSalesmanIds(context);
            return createEstimates({ warehouseId, salesmanId, createdBy: salesmanId, input });
        }),

    /**
     * Get order by ID
     * REST: GET /salesmen/orders/:id
     */
    getOrderById: salesmanProcedure
        .route({
            method: "GET",
            path: "/salesmen/orders/{id}",
            tags: ["Salesman"],
            summary: "Get order by ID",
            description: "Get detailed order information by ID",
        })
        .input(z.object({ id: z.number() }))
        .handler(async ({ input }) => {
            const orderData = await db.query.order.findFirst({
                where: eq(order.id, input.id),
                with: {
                    items: true,
                    user: {
                        columns: {
                            id: true,
                            name: true,
                            email: true,
                            phoneNumber: true,
                            shopName: true,
                            ownerName: true,
                        },
                    },
                },
            });

            if (!orderData) {
                throw new ORPCError("NOT_FOUND", { message: "Order not found" });
            }

            return { order: orderData };
        }),

    /**
     * Get all salesmen with stats
     * REST: GET /salesmen
     */
    getAll: adminProcedure
        .route({
            method: "GET",
            path: "/salesmen",
            tags: ["Sales Management"],
            summary: "Get all salesmen",
            description: "Get all salesmen with estimate counts and assigned customers count",
        })
        .handler(async () => {
            const salesmenData = await db
                .select({
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    createdAt: user.createdAt,
                    banned: user.banned,
                    estimatesCount: sql<number>`COALESCE((
            SELECT COUNT(*)::int FROM estimate WHERE estimate.salesman_id = "user"."id"
          ), 0)`,
                    assignedCustomersCount: sql<number>`COALESCE((
            SELECT COUNT(*)::int FROM customer_assignment WHERE customer_assignment.salesman_id = "user"."id"
          ), 0)`,
                })
                .from(user)
                .where(eq(user.role, "salesman"))
                .orderBy(user.name);

            const totalEstimates = salesmenData.reduce(
                (sum, s) => sum + (s.estimatesCount || 0),
                0
            );
            const activeCount = salesmenData.filter((s) => !s.banned).length;

            return {
                salesmen: salesmenData.map((s) => ({
                    ...s,
                    banned: s.banned || false,
                    estimatesCount: s.estimatesCount || 0,
                    assignedCustomersCount: s.assignedCustomersCount || 0,
                })),
                stats: {
                    total: salesmenData.length,
                    totalEstimates,
                    activeCount,
                },
            };
        }),

    /**
     * Get salesman by ID with assigned customers
     * REST: GET /salesmen/:id
     */
    getById: adminProcedure
        .route({
            method: "GET",
            path: "/salesmen/{id}",
            tags: ["Sales Management"],
            summary: "Get salesman by ID",
            description: "Get salesman details with their assigned customers",
        })
        .input(salesmanIdSchema)
        .handler(async ({ input }) => {
            const [salesmanData] = await db
                .select({
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    phoneNumber: user.phoneNumber,
                    createdAt: user.createdAt,
                    banned: user.banned,
                    estimatesCount: sql<number>`COALESCE((
            SELECT COUNT(*)::int FROM estimate WHERE estimate.salesman_id = "user"."id"
          ), 0)`,
                })
                .from(user)
                .where(and(eq(user.id, input.id), eq(user.role, "salesman")));

            if (!salesmanData) {
                throw new ORPCError("NOT_FOUND", { message: "Salesman not found" });
            }

            // Get assigned customers
            const assignments = await db
                .select({
                    customerId: customerAssignment.customerId,
                    assignedAt: customerAssignment.assignedAt,
                    customerName: user.name,
                    customerEmail: user.email,
                    customerPhone: user.phoneNumber,
                    customerShopName: user.shopName,
                })
                .from(customerAssignment)
                .innerJoin(user, eq(customerAssignment.customerId, user.id))
                .where(eq(customerAssignment.salesmanId, input.id))
                .orderBy(user.name);

            const assignedCustomers = assignments.map((a) => ({
                id: a.customerId,
                name: a.customerName,
                email: a.customerEmail,
                phoneNumber: a.customerPhone,
                shopName: a.customerShopName,
                assignedAt: a.assignedAt,
            }));

            return {
                salesman: {
                    ...salesmanData,
                    banned: salesmanData.banned || false,
                    estimatesCount: salesmanData.estimatesCount || 0,
                    assignedCustomers,
                    assignedCustomersCount: assignedCustomers.length,
                },
            };
        }),

    /**
     * Get customers not assigned to any salesman
     * REST: GET /salesmen/unassigned-customers
     */
    getUnassignedCustomers: adminProcedure
        .route({
            method: "GET",
            path: "/salesmen/unassigned-customers",
            tags: ["Sales Management"],
            summary: "Get unassigned customers",
            description: "Get customers not assigned to any salesman",
        })
        .handler(async () => {
            // Get customer IDs that are already assigned
            const assignedIds = await db
                .select({ customerId: customerAssignment.customerId })
                .from(customerAssignment);

            const assignedCustomerIds = assignedIds.map((a) => a.customerId);

            // Get customers not in assigned list
            const customers = await db
                .select({
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    shopName: user.shopName,
                })
                .from(user)
                .where(
                    assignedCustomerIds.length > 0
                        ? and(
                            eq(user.role, "customer"),
                            notInArray(user.id, assignedCustomerIds)
                        )
                        : eq(user.role, "customer")
                )
                .orderBy(user.name);

            return { customers };
        }),

    /**
     * Assign customers to a salesman
     * REST: POST /salesmen/assign
     */
    assignCustomers: adminProcedure
        .route({
            method: "POST",
            path: "/salesmen/assign",
            tags: ["Sales Management"],
            summary: "Assign customers",
            description: "Assign one or more customers to a salesman",
        })
        .input(assignCustomersSchema)
        .handler(async ({ input, context }) => {
            const [salesman] = await db
                .select({ warehouseId: user.warehouseId })
                .from(user)
                .where(and(eq(user.id, input.salesmanId), eq(user.role, "salesman")));

            if (!salesman?.warehouseId) {
                throw new ORPCError("NOT_FOUND", { message: "Salesman not found" });
            }
            const warehouseId = salesman.warehouseId;

            // Insert assignments
            await db.insert(customerAssignment).values(
                input.customerIds.map((customerId) => ({
                    warehouseId,
                    customerId,
                    salesmanId: input.salesmanId,
                    assignedBy: context.session.user.id,
                }))
            );

            return {
                message: `${input.customerIds.length} customer(s) assigned successfully`,
            };
        }),

    /**
     * Unassign a customer from a salesman
     * REST: DELETE /salesmen/unassign
     */
    unassignCustomer: adminProcedure
        .route({
            method: "DELETE",
            path: "/salesmen/unassign",
            tags: ["Sales Management"],
            summary: "Unassign customer",
            description: "Remove a customer assignment from a salesman",
        })
        .input(unassignCustomerSchema)
        .handler(async ({ input }) => {
            await db
                .delete(customerAssignment)
                .where(
                    and(
                        eq(customerAssignment.salesmanId, input.salesmanId),
                        eq(customerAssignment.customerId, input.customerId)
                    )
                );

            return { message: "Customer unassigned successfully" };
        }),

    /**
     * Update an existing estimate
     * REST: PUT /salesmen/estimates/:id
     */
    updateEstimate: salesmanProcedure
        .route({
            method: "PUT",
            path: "/salesmen/estimates/{id}",
            tags: ["Salesman"],
            summary: "Update estimate",
            description: "Update an existing estimate's items, discount, or metadata",
        })
        .input(updateSalesmanEstimateSchema)
        .handler(async ({ context, input }) => {
            const { salesmanId, warehouseId } = getWarehouseSalesmanIds(context);
            return updateEstimateRecord({ warehouseId, salesmanId, input });
        }),

    /**
     * Send a draft estimate (transitions to sent or pending)
     * REST: POST /salesmen/estimates/:id/send
     */
    sendEstimate: salesmanProcedure
        .route({
            method: "POST",
            path: "/salesmen/estimates/{id}/send",
            tags: ["Salesman"],
            summary: "Send estimate",
            description: "Send a draft estimate to the customer",
        })
        .input(z.object({ id: z.number() }))
        .handler(async ({ context, input }) => {
            const userId = context.session.user.id;
            const userRole = context.session.user.role;

            const existingEstimate = await db.query.estimate.findFirst({
                where: eq(estimate.id, input.id),
            });

            if (!existingEstimate) {
                throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
            }

            if (existingEstimate.salesmanId !== userId && userRole !== "admin") {
                throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
            }

            if (existingEstimate.status !== "draft") {
                throw new ORPCError("BAD_REQUEST", { message: "Only draft estimates can be sent" });
            }

            const discountPercent = Number(existingEstimate.discountPercent || 0);
            const newStatus = discountPercent > 5 ? "pending" : "sent";

            const updateData: Record<string, unknown> = { status: newStatus };
            if (newStatus === "sent") {
                updateData.sentAt = new Date();
                updateData.approvedAt = existingEstimate.approvedAt ?? new Date();
            }

            await db.update(estimate).set(updateData).where(eq(estimate.id, input.id));

            return { success: true };
        }),

    /**
     * Delete an estimate
     * REST: DELETE /salesmen/estimates/:id
     */
    deleteEstimate: salesmanProcedure
        .route({
            method: "DELETE",
            path: "/salesmen/estimates/{id}",
            tags: ["Salesman"],
            summary: "Delete estimate",
            description: "Delete an estimate that hasn't been converted",
        })
        .input(z.object({ id: z.number() }))
        .handler(async ({ context, input }) => {
            const userId = context.session.user.id;
            const userRole = context.session.user.role;

            const existingEstimate = await db.query.estimate.findFirst({
                where: eq(estimate.id, input.id),
            });

            if (!existingEstimate) {
                throw new ORPCError("NOT_FOUND", { message: "Estimate not found" });
            }

            if (existingEstimate.salesmanId !== userId && userRole !== "admin") {
                throw new ORPCError("FORBIDDEN", { message: "Not authorized" });
            }

            if (existingEstimate.status === "converted") {
                throw new ORPCError("BAD_REQUEST", { message: "Cannot delete converted estimates" });
            }

            await db.delete(estimate).where(eq(estimate.id, input.id));

            return { success: true };
        }),

    /**
     * Convert an estimate to an order
     * REST: POST /salesmen/estimates/:id/convert
     */
    convertEstimateToOrder: salesmanProcedure
        .route({
            method: "POST",
            path: "/salesmen/estimates/{id}/convert",
            tags: ["Salesman"],
            summary: "Convert estimate to order",
            description: "Block seller-side estimate conversion; only the receiver can accept an estimate",
        })
        .input(z.object({
            id: z.number(),
            shippingName: z.string().min(1),
            shippingPhone: z.string().min(1),
            shippingAddress: z.string().min(1),
            shippingCity: z.string().min(1),
            shippingArea: z.string().optional().nullable(),
            shippingPostalCode: z.string().optional().nullable(),
            customerNote: z.string().optional().nullable(),
        }))
        .handler(() => {
            throw new ORPCError("FORBIDDEN", {
                message: "Only the estimate receiver can accept and convert estimates",
            });
        }),
};

