/**
 * Development seed for an empty local database: the four test sign-ins, a small
 * catalog, stock, and orders at every stage.
 *
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-local.ts
 *
 * Only the sign-ins are written directly. Everything after that calls the app's
 * own procedures as that user, so ids, stock, invoices and ledger rows come out
 * the way the screens make them. Refuses to run on a database that is not on
 * this PC, or that already has products.
 */
import { randomUUID } from "node:crypto";
import { auth } from "@bikalpo-project/auth";
import { getPhoneAuthEmail } from "@bikalpo-project/auth/phone-identity";
import { db } from "@bikalpo-project/db";
import { ensureDefaultFinancePaymentAccounts } from "@bikalpo-project/db/accounting-seed";
import {
  coreProductIdentity,
  financePaymentAccount,
  inventory,
  invoice,
  order,
  orderItem,
  product,
  productVariant,
  sellerApplication,
  user,
  warehouseApplication,
} from "@bikalpo-project/db/schema";
import { createRouterClient } from "@orpc/server";
import { asc, desc, eq } from "drizzle-orm";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import {
  buildSharedApplicationValues,
  generateApplicationNumber,
} from "../routers/helpers/application-fields";
import {
  approveSellerApplicationById,
  approveWarehouseApplicationById,
} from "../routers/helpers/approve-application";
import {
  ensurePendingKycForUser,
  verifyKycForUser,
} from "../routers/helpers/kyc-verification";
import { ensurePosPaymentAccount } from "../services/owner-finance-accounts";

const NOTE = "Local development test account.";
const DOCUMENT =
  "http://bikalpo.localhost:3001/dev-fixtures/registration-sample.svg";
const IMAGE = "/placeholder-image.svg";
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

const PHONES = {
  admin: "+8801841151828",
  warehouse: "+8801716399471",
  shop: "+8801841151827",
  consumer: "+8801851151827",
};

/** dev-seed-synthetic-wholesalers.ts uses types 3, 4, 5, 7 and 8 by id. */
const TYPES = [
  { name: "General", slug: "general", family: "generic" },
  { name: "Bulk Liquid", slug: "bulk-liquid", family: "bulk_liquid" },
  { name: "Grocery", slug: "grocery", family: "grocery" },
  { name: "LPG", slug: "lpg", family: "lpg" },
  { name: "Fashion", slug: "fashion", family: "fashion" },
  { name: "Stationery", slug: "stationery", family: "generic" },
  { name: "Electronics", slug: "electronics", family: "electronics" },
  { name: "Footwear", slug: "footwear", family: "footwear" },
] as const;

const measured = (value: string, measurementUnit: string, container: string) =>
  ({ kind: "measurement", value, measurementUnit, container }) as const;

type SeedProduct = {
  name: string;
  type: string;
  category: [name: string, sub: string];
  brands: string[];
  variants: {
    definition: ReturnType<typeof measured>;
    cost: number;
    wholesale: number;
    retail: number;
    /** LPG: what the empty cylinder takes off the New price. */
    exchangeCredit?: number;
  }[];
};

const PRODUCTS: SeedProduct[] = [
  { name: "Miniket Rice", type: "grocery", category: ["Rice", "Miniket"], brands: ["ACI", "PRAN"], variants: [
    { definition: measured("5", "KG", "packet"), cost: 340, wholesale: 365, retail: 395 },
    { definition: measured("25", "KG", "sack"), cost: 1620, wholesale: 1725, retail: 1850 } ] },
  { name: "Soybean Oil", type: "grocery", category: ["Oil", "Soybean"], brands: ["Fresh"], variants: [
    { definition: measured("1", "L", "bottle"), cost: 168, wholesale: 176, retail: 189 },
    { definition: measured("5", "L", "bottle"), cost: 820, wholesale: 858, retail: 915 } ] },
  { name: "Red Lentil", type: "grocery", category: ["Pulses", "Lentil"], brands: ["PRAN"], variants: [
    { definition: measured("1", "KG", "packet"), cost: 118, wholesale: 126, retail: 140 } ] },
  { name: "Sugar", type: "grocery", category: ["Sugar", "White Sugar"], brands: ["Fresh"], variants: [
    { definition: measured("1", "KG", "packet"), cost: 119, wholesale: 126, retail: 135 } ] },
  { name: "Iodised Salt", type: "grocery", category: ["Salt", "Iodised"], brands: ["ACI"], variants: [
    { definition: measured("1", "KG", "packet"), cost: 33, wholesale: 37, retail: 42 } ] },
  { name: "LPG Cylinder", type: "lpg", category: ["LPG", "Cylinder"], brands: ["Bashundhara", "Omera"], variants: [
    { definition: measured("12", "KG", "cylinder"), cost: 2650, wholesale: 2800, retail: 2950, exchangeCredit: 1500 },
    { definition: measured("33", "KG", "cylinder"), cost: 6400, wholesale: 6700, retail: 7050, exchangeCredit: 3200 } ] },
];

const slugOf = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const step = (text: string) => console.log(`- ${text}`);

/** The app's procedures, called as this user. */
async function clientFor(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId) });
  if (!row) throw new Error(`User ${userId} not found`);
  const session = {
    user: row,
    session: { id: "seed", userId, token: "seed", expiresAt: new Date(Date.now() + 3_600_000) },
  } as unknown as Context["session"];
  return createRouterClient(appRouter, {
    context: {
      session,
      realtime: { emitToShop: () => undefined, emitToOrder: () => undefined },
    },
  });
}

async function createSignIn(phone: string, name: string, role?: string) {
  const { internalAdapter } = await auth.$context;
  const created = await internalAdapter.createUser({
    name,
    email: getPhoneAuthEmail(phone),
    emailVerified: false,
    phoneNumber: phone,
    phoneNumberVerified: true,
    ...(role ? { role } : {}),
  });
  return created.id;
}

const shared = (ownerName: string, phoneNumber: string, businessNature: "wholesaler" | "retail_shop") => ({
  ownerName,
  phoneNumber,
  tradeLicenseNumber: `DEV-SAMPLE-${phoneNumber.slice(-4)}`,
  documents: [DOCUMENT],
  documentUrls: { tradeLicense: DOCUMENT, nid: DOCUMENT, shopPhoto: DOCUMENT, storeFront: DOCUMENT, warehouse: DOCUMENT },
  businessNature,
  productTypeId: 3,
  yearsInBusiness: "1 - 5 Years",
  monthlyRevenue: "৳2 Lakh - ৳10 Lakh",
  latitude: "23.8069",
  longitude: "90.3687",
  area: "Mirpur",
  district: "Dhaka",
  division: "Dhaka",
  postCode: "1216",
  selectedPlan: "free_trial",
});

async function accounts() {
  const adminId = await createSignIn(PHONES.admin, "Bikalpo Admin", "admin");
  const admin = await clientFor(adminId);
  for (const [displayOrder, type] of TYPES.entries()) {
    await admin.adminProductType.create({ ...type, displayOrder });
  }

  const warehouseId = await createSignIn(PHONES.warehouse, "Algoverse Owner");
  const [warehouseApp] = await db
    .insert(warehouseApplication)
    .values({
      userId: warehouseId,
      applicationNumber: await generateApplicationNumber("WAREHOUSE"),
      warehouseName: "Algoverse Wholesale",
      warehouseAddress: "Plot 12, Section 7, Mirpur, Dhaka",
      ...buildSharedApplicationValues(shared("Algoverse Owner", PHONES.warehouse, "wholesaler"), "Grocery"),
    })
    .returning();
  await approveWarehouseApplicationById(warehouseApp!.id, { adminId, adminNotes: NOTE });

  const shopId = await createSignIn(PHONES.shop, "Mirpur Shop Owner");
  const [shopApp] = await db
    .insert(sellerApplication)
    .values({
      userId: shopId,
      applicationNumber: await generateApplicationNumber("SELLER"),
      shopName: "Mirpur Bazar Store",
      businessType: "retail",
      shopAddress: "House 4, Road 2, Section 10, Mirpur, Dhaka",
      thana: "Mirpur",
      ...buildSharedApplicationValues(shared("Mirpur Shop Owner", PHONES.shop, "retail_shop"), "Grocery"),
    })
    .returning();
  await approveSellerApplicationById(shopApp!.id, { adminId, adminNotes: NOTE });

  for (const id of [warehouseId, shopId]) {
    await ensurePendingKycForUser(id);
    await verifyKycForUser(id, { adminId, adminNotes: NOTE });
  }
  const consumerId = await createSignIn(PHONES.consumer, "Test Customer");
  await ensureDefaultFinancePaymentAccounts({ ownerId: warehouseId, ownerType: "warehouse" });
  await ensureDefaultFinancePaymentAccounts({ ownerId: shopId, ownerType: "shop" });
  step("4 sign-ins, 8 product types");
  return { adminId, warehouseId, shopId, consumerId };
}

type Ids = Awaited<ReturnType<typeof accounts>>;

async function catalog({ adminId, warehouseId, shopId }: Ids) {
  const admin = await clientFor(adminId);
  const warehouse = await clientFor(warehouseId);
  const shop = await clientFor(shopId);

  const brands = new Map<string, number>();
  for (const name of new Set(PRODUCTS.flatMap((item) => item.brands))) {
    await admin.brand.create({ name, slug: slugOf(name) });
  }
  for (const row of await db.query.brand.findMany()) brands.set(row.name, row.id);

  const categories = new Map<string, number>();
  for (const item of PRODUCTS) {
    const type = await db.query.productType.findFirst({
      where: (table, { eq: equals }) => equals(table.slug, item.type),
    });
    const [categoryName, subName] = item.category;
    let categoryId = categories.get(categoryName);
    if (!categoryId) {
      await admin.category.create({ name: categoryName, slug: slugOf(categoryName), typeId: type!.id });
      const row = await db.query.category.findFirst({
        where: (table, { eq: equals }) => equals(table.slug, slugOf(categoryName)),
      });
      categoryId = row!.id;
      categories.set(categoryName, categoryId);
      await admin.adminWarehouseAssignment.assign({ warehouseId, categoryId });
      await admin.adminShopCategoryAssignment.assignShopCategory({ shopId, categoryId });
    }
    await admin.adminSubcategory.create({ name: subName, slug: slugOf(`${categoryName}-${subName}`), categoryId });
    const sub = await db.query.subCategory.findFirst({
      where: (table, { eq: equals }) => equals(table.slug, slugOf(`${categoryName}-${subName}`)),
    });
    const { id: coreProductId } = await admin.adminCoreProduct.create({
      name: item.name,
      slug: slugOf(item.name),
      image: IMAGE,
      categoryId,
      subCategoryId: sub!.id,
    });

    const optionIds: number[] = [];
    for (const variant of item.variants) {
      await admin.adminVariantOption.create({
        definition: variant.definition,
        typeId: type!.id,
        categoryId: null,
        reuseExisting: true,
      });
      const options = await db.query.variantOption.findMany({
        where: (table, { eq: equals }) => equals(table.typeId, type!.id),
      });
      const wanted = JSON.stringify(Object.values(variant.definition)).toLowerCase();
      const match = options.find((row) => {
        const saved = row.definition as typeof variant.definition | null;
        return (
          !!saved &&
          JSON.stringify([saved.kind, saved.value, saved.measurementUnit, saved.container]).toLowerCase() === wanted
        );
      });
      if (!match) throw new Error(`Variant for ${item.name} was not saved`);
      optionIds.push(match.id);
    }

    const isLpg = item.type === "lpg";
    const details = {
      name: item.name,
      image: IMAGE,
      visibility: "public" as const,
      isReturnablePack: isLpg,
      deliveryCostMethod: "per_unit" as const,
      defaultDeliveryCost: isLpg ? "30" : "5",
    };
    const brandsFor = (price: "wholesale" | "retail") =>
      item.brands.map((name) => ({
        brandId: brands.get(name)!,
        variants: item.variants.map((variant, index) => ({
          variantOptionId: optionIds[index]!,
          retailPrice: String(variant[price]),
          ...(variant.exchangeCredit
            ? {
                exchangeEnabled: true,
                exchangeCreditAmount: String(variant.exchangeCredit),
                saleTypePrices: {
                  New: String(variant[price]),
                  Exchange: String(variant[price] - variant.exchangeCredit),
                },
              }
            : {}),
        })),
      }));
    const publish = { status: "active" as const };
    // Sellers save one brand at a time.
    for (const brand of brandsFor("wholesale")) {
      await warehouse.warehouse.configureWarehouseCoreProducts({ coreProductId, details, brands: [brand], publish });
    }
    for (const brand of brandsFor("retail")) {
      await shop.shopOwner.configureShopCoreProducts({ coreProductId, details, brands: [brand], publish });
    }
  }
  step(`${PRODUCTS.length} products with prices in both stores`);
}

async function stockOf(ownerId: string) {
  const rows = await db
    .select({ inventoryId: inventory.id, price: inventory.retailPrice, variantId: productVariant.id, optionId: productVariant.sourceVariantOptionId, coreName: coreProductIdentity.name, productId: productVariant.productId })
    .from(inventory)
    .innerJoin(productVariant, eq(productVariant.id, inventory.variantId))
    .innerJoin(product, eq(product.id, productVariant.productId))
    .innerJoin(coreProductIdentity, eq(coreProductIdentity.id, product.coreProductId))
    .where(eq(inventory.ownerId, ownerId))
    .orderBy(asc(inventory.id));
  return rows;
}

async function paymentAccount(ownerId: string, type: "cash" | "bank") {
  const rows = await db.query.financePaymentAccount.findMany({
    where: eq(financePaymentAccount.ownerId, ownerId),
  });
  const row = rows.find((account) => account.type === type) ?? rows[0];
  if (!row) throw new Error(`No ${type} account for ${ownerId}`);
  return row.id;
}

async function purchases({ warehouseId, shopId }: Ids) {
  for (const [ownerId, key, quantity] of [
    [warehouseId, "warehouse", 2000],
    [shopId, "shopOwner", 60],
  ] as const) {
    const client = await clientFor(ownerId);
    const cash = await paymentAccount(ownerId, "cash");
    await client.finance.createMoneyMovement({
      type: "money_in",
      paymentAccountId: cash,
      paymentDate: today,
      paymentMethod: "cash",
      partyName: "Owner",
      notes: "Opening capital",
      lines: [{ accountName: "Owner Capital", amount: key === "warehouse" ? 40_000_000 : 1_000_000 }],
    });
    await client[key].createSupplier({ name: "Meghna Group", phone: "01711000001", address: "Tejgaon, Dhaka" });
    const supplier = await db.query.supplier.findFirst({
      where: (table, { eq: equals }) => equals(table.addedBy, ownerId),
    });
    const stock = await stockOf(ownerId);
    const seen = new Map<string, number>();
    await client.purchase.confirmManual({
      supplierId: supplier!.id,
      idempotencyKey: randomUUID(),
      purchaseDate: today,
      supplierInvoiceNo: "MG-1001",
      note: "Opening stock",
      paidAmount: 100_000,
      paymentAccountId: cash,
      paymentMethod: "cash",
      items: stock.map((row) => {
        const variants = PRODUCTS.find((item) => item.name === row.coreName)!.variants;
        const index = seen.get(String(row.productId)) ?? 0;
        seen.set(String(row.productId), index + 1);
        const { cost, wholesale } = variants[index % variants.length]!;
        return { inventoryId: row.inventoryId, quantity, unitCost: key === "warehouse" ? cost : wholesale };
      }),
    });
  }
  step("Opening capital, one supplier and one purchase per store");
}

async function latestOrderOf(userId: string) {
  const row = await db.query.order.findFirst({ where: eq(order.userId, userId), orderBy: [desc(order.id)] });
  return row!;
}

/** Retailer orders from the wholesaler, left at every stage. */
async function wholesaleOrders({ warehouseId, shopId }: Ids) {
  const warehouse = await clientFor(warehouseId);
  const shop = await clientFor(shopId);
  const owner = await db.query.user.findFirst({ where: eq(user.id, warehouseId) });
  const stock = await stockOf(warehouseId);
  const cash = await paymentAccount(shopId, "cash");

  for (let index = 0; index < 45; index++) {
    const lines = [stock[index % stock.length]!, stock[(index * 3 + 1) % stock.length]!];
    const unique = [...new Map(lines.map((row) => [row.variantId, row])).values()];
    await shop.shopOwner.placeWarehouseOrder({
      warehouseSlug: owner!.warehouseSlug!,
      items: unique.map((row, line) => ({ variantId: row.variantId, quantity: 2 + ((index + line) % 5) })),
      shippingName: "Mirpur Bazar Store",
      shippingPhone: "01841151827",
      shippingAddress: "House 4, Road 2, Section 10, Mirpur, Dhaka",
      shippingCity: "Dhaka",
      shippingArea: "Mirpur",
      lat: "23.8069",
      lng: "90.3687",
    });
    const placed = await latestOrderOf(shopId);
    const stage = index % 5;
    if (stage === 0) continue;
    if (stage === 1 && index % 10 === 1) {
      await warehouse.warehouse.reviewOrder({ orderId: placed.id, decision: "reject", approvalNote: "Out of stock" });
      continue;
    }
    await warehouse.warehouse.reviewOrder({ orderId: placed.id, decision: "accept" });
    if (stage === 1) continue;
    if (stage === 2) {
      const items = await db.query.orderItem.findMany({ where: eq(orderItem.orderId, placed.id) });
      await warehouse.warehouse.createPartialDispatchInvoice({
        orderId: placed.id,
        items: [{ orderItemId: items[0]!.id, quantity: 1 }],
      });
      continue;
    }
    await warehouse.warehouse.createFullDispatchInvoice({ orderId: placed.id });
    const bill = await db.query.invoice.findFirst({ where: eq(invoice.orderId, placed.id) });
    await warehouse.warehouse.configureDispatchFulfillment({ invoiceId: bill!.id, fulfillmentMode: "delivery" });
    if (stage === 3) continue;
    await warehouse.warehouse.completeInvoice({ invoiceId: bill!.id });
    if (index % 10 === 4) {
      await shop.purchase.payOrderInvoices({
        orderId: placed.id,
        invoiceIds: [bill!.id],
        amount: Number(bill!.grandTotal),
        idempotencyKey: randomUUID(),
        paymentAccountId: cash,
        paymentDate: today,
        paymentMethod: "cash",
      });
    }
  }
  step("45 wholesale orders: pending, rejected, accepted, part-invoiced, invoiced, delivered, paid");
}

/** Consumer orders from the retailer, left at every stage. */
async function consumerOrders({ shopId, consumerId }: Ids) {
  const shop = await clientFor(shopId);
  const consumer = await clientFor(consumerId);
  const stock = await stockOf(shopId);
  for (let index = 0; index < 8; index++) {
    const row = stock[index % stock.length]!;
    await consumer.customer.addToCart({
      productId: row.productId,
      variantId: row.variantId,
      shopId,
      quantity: 1 + (index % 3),
      purchaseMode: "direct",
      replaceCart: true,
    });
    await consumer.customer.placeOrder({
      shippingInfo: { name: "Test Customer", phone: "01851151827", address: "Flat 5B, Section 11, Mirpur, Dhaka", city: "Dhaka", area: "Mirpur", lat: "23.8190", lng: "90.3655" },
      paymentMethod: "cash_on_delivery",
    });
    const placed = await latestOrderOf(consumerId);
    if (index % 4 === 0) continue;
    await shop.shopOwner.acceptIncomingOrder({ orderId: placed.id });
    if (index % 4 === 1) continue;
    await shop.shopOwner.createIncomingOrderInvoice({ orderId: placed.id, fulfillmentMode: "delivery" });
    if (index % 4 === 2) continue;
    const bill = await db.query.invoice.findFirst({ where: eq(invoice.orderId, placed.id) });
    await shop.shopOwner.completeIncomingInvoice({ invoiceId: bill!.id, handoffBalancePaid: true, handoffPaymentMethod: "cash" });
  }
  step("8 consumer orders: pending, accepted, invoiced, delivered");
}

async function counterSales({ warehouseId, shopId }: Ids) {
  for (const [ownerId, ownerType, pos] of [
    [warehouseId, "warehouse", "wholesalerPos"],
    [shopId, "shop", "retailerPos"],
  ] as const) {
    const client = await clientFor(ownerId);
    const stock = await stockOf(ownerId);
    for (const [index, paymentMethod] of (["cash", "bank", "online"] as const).entries()) {
      const line = stock[index]!;
      const quantity = 1 + index;
      await client[pos].completeSale({
        checkoutRequestId: randomUUID(),
        paymentMethod,
        paymentAccountId: (await ensurePosPaymentAccount(db, { ownerId, ownerType, method: paymentMethod })).id,
        tenderedAmount: Number(line.price) * quantity,
        ...(paymentMethod === "cash" ? {} : { transactionRef: `TRX-${index}` }),
        items: [{ variantId: line.variantId, quantity, saleMode: "new" }],
      });
    }
    // One store only: expense numbers restart per store but must be unique
    // across all of them, so a second store's first expense of the day fails.
    if (ownerType !== "shop") continue;
    await client.finance.createDaybookExpense({
      lines: [{ category: "Rent", amount: 12_000, description: "Shop rent" }],
      paymentAccountId: await paymentAccount(ownerId, "cash"),
      paymentDate: today,
      paymentMethod: "cash",
    });
  }
  step("3 POS sales per store, one retailer expense");
}

const { hostname } = new URL(process.env.DATABASE_URL ?? "postgres://missing");
if (!["127.0.0.1", "localhost"].includes(hostname)) {
  throw new Error("This seed only runs on a database on this PC.");
}
if (await db.query.product.findFirst({ columns: { id: true } })) {
  throw new Error("This database already has products. Start from an empty one (db:setup).");
}
const ids = await accounts();
await catalog(ids);
await purchases(ids);
await wholesaleOrders(ids);
await consumerOrders(ids);
await counterSales(ids);
process.exit(0);
