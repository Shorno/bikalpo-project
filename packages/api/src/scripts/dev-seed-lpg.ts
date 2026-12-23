/**
 * LPG test data, after dev-seed-local.ts: the products a Bangladeshi LPG shop
 * sells, stock for both stores, and orders at every stage. The client tests
 * with LPG, so use these records first.
 *
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-lpg.ts            catalog and stock (safe to repeat)
 *   bun --env-file=../../apps/server/.env src/scripts/dev-seed-lpg.ts --orders   also add a new set of orders
 *   … --orders="ready for pickup"                                               only the orders whose step has that text
 *
 * Refill prices follow BERC's December 2026 rate for private LPG: ৳2,135 for
 * 12 KG (৳177.91 a KG), of which the distributor keeps ৳85 and the retailer
 * ৳70. The empty cylinder, accessory and stove prices are estimates.
 *
 * Everything goes through the app's own procedures. Only runs on this PC.
 */
import { randomUUID } from "node:crypto";
import { auth } from "@bikalpo-project/auth";
import { getPhoneAuthEmail } from "@bikalpo-project/auth/phone-identity";
import { db } from "@bikalpo-project/db";
import {
  brand,
  category,
  coreProductIdentity,
  deliveryGroupInvoice,
  financePaymentAccount,
  inventory,
  invoice,
  order,
  orderItem,
  product,
  productType,
  productVariant,
  subCategory,
  supplier,
  user,
  variantOption,
} from "@bikalpo-project/db/schema";
import { createRouterClient } from "@orpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Context } from "../context";
import { appRouter } from "../routers/index";

const { hostname } = new URL(process.env.DATABASE_URL ?? "postgres://missing");
if (!["127.0.0.1", "localhost"].includes(hostname)) {
  throw new Error("This seed only runs on a database on this PC.");
}

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const IMAGES = "/dev-fixtures/lpg";

// ── Prices ──────────────────────────────────────────────────────
type Price = { cost: number; wholesale: number; retail: number; bottle?: number };

/** A refill at BERC's rate; New adds the price of the empty cylinder. */
function cylinder(kg: number, bottle: number): Price {
  const retail = Math.round((2135 / 12) * kg);
  const wholesale = retail - Math.round((70 / 12) * kg);
  return { retail, wholesale, cost: wholesale - Math.round((85 / 12) * kg), bottle };
}
const goods = (retail: number): Price => ({
  retail,
  wholesale: Math.round(retail * 0.9),
  cost: Math.round(retail * 0.82),
});

const KG: Record<string, Price> = {
  "5.5": cylinder(5.5, 900),
  "12": cylinder(12, 1500),
  "15": cylinder(15, 1700),
  "30": cylinder(30, 3000),
  "33": cylinder(33, 3200),
  "35": cylinder(35, 3300),
  "45": cylinder(45, 4200),
};

// ── Catalog ─────────────────────────────────────────────────────
type Size =
  | { kind: "measurement"; value: string; measurementUnit: string; container: string }
  | { kind: "attribute"; attribute: string; value: string };
type Line = { size: Size; price: Price };
type LpgProduct = {
  name: string;
  category: string;
  sub: string;
  image: string;
  deliveryCost: string;
  brands: Record<string, { image?: string; lines: Line[] }>;
};

const kg = (...values: string[]): Line[] =>
  values.map((value) => ({
    size: { kind: "measurement", value, measurementUnit: "KG", container: "cylinder" },
    price: KG[value]!,
  }));
/** The LPG type allows only the attributes Type and Size. */
const size = (value: string, retail: number): Line => ({
  size: { kind: "attribute", attribute: "Size", value },
  price: goods(retail),
});
const kind = (value: string, retail: number): Line => ({
  size: { kind: "attribute", attribute: "Type", value },
  price: goods(retail),
});

const CATALOG: LpgProduct[] = [
  {
    name: "LPG Cylinder", category: "LPG", sub: "Cylinder", image: "cylinder-red", deliveryCost: "30",
    brands: {
      // 33 KG stays on the first two: dev-seed-local.ts sold it already.
      Bashundhara: { image: "cylinder-red", lines: kg("12", "30", "33", "45") },
      Omera: { image: "cylinder-green", lines: kg("5.5", "12", "33", "35", "45") },
      Beximco: { image: "cylinder-blue", lines: kg("12") },
      TotalGaz: { image: "cylinder-orange", lines: kg("12", "15", "33") },
      Jamuna: { image: "cylinder-blue", lines: kg("12") },
      Fresh: { image: "cylinder-green", lines: kg("12") },
      BM: { image: "cylinder-orange", lines: kg("12", "33", "45") },
    },
  },
  {
    name: "Gas Regulator", category: "Accessories", sub: "Regulator", image: "regulator", deliveryCost: "10",
    brands: {
      RFL: { lines: [size("20 MM", 340), size("22 MM", 353)] },
      IGT: { lines: [size("22 MM", 960)] },
    },
  },
  {
    name: "Gas Hose Pipe", category: "Accessories", sub: "Hose Pipe", image: "hose", deliveryCost: "10",
    brands: { RFL: { lines: [size("6 FT", 180), size("10 FT", 290)] } },
  },
  {
    name: "Hose Clamp", category: "Accessories", sub: "Hose Clamp", image: "clamp", deliveryCost: "5",
    brands: { RFL: { lines: [size("Standard", 40)] } },
  },
  {
    name: "Single Burner Stove", category: "Gas Stove", sub: "1 Burner", image: "stove-1", deliveryCost: "60",
    brands: { RFL: { lines: [kind("LPG", 1650), kind("NG", 1650)] } },
  },
  {
    name: "Double Burner Stove", category: "Gas Stove", sub: "2 Burner", image: "stove-2", deliveryCost: "80",
    brands: {
      Gazi: { lines: [kind("LPG", 4500)] },
      Walton: { lines: [kind("LPG", 3900), kind("NG", 3900)] },
    },
  },
];

const slugOf = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const sizeKey = (value: Size) =>
  (value.kind === "measurement"
    ? [value.kind, value.value, value.measurementUnit, value.container]
    : [value.kind, value.attribute, value.value]
  ).join("|").toLowerCase();

async function signedIn(phoneNumber: string) {
  const row = await db.query.user.findFirst({ where: eq(user.phoneNumber, phoneNumber) });
  if (!row) throw new Error(`No user with ${phoneNumber}. Run dev-seed-local.ts first.`);
  const session = {
    user: row,
    session: { id: "seed", userId: row.id, token: "seed", expiresAt: new Date(Date.now() + 3_600_000) },
  } as unknown as Context["session"];
  const api = createRouterClient(appRouter, {
    context: {
      session,
      realtime: { emitToShop: () => undefined, emitToOrder: () => undefined },
    },
  });
  return { api, id: row.id, row };
}

const ordersFlag = process.argv.find((arg) => arg.startsWith("--orders"));
const onlyOrders = ordersFlag?.split("=")[1]?.toLowerCase();

/** One failed step says so and the rest still runs. */
async function step<T>(name: string, run: () => Promise<T>) {
  const isOrder = /^(Consumer|Retailer): /.test(name);
  if (isOrder && onlyOrders && !name.toLowerCase().includes(onlyOrders)) return null;
  try {
    const result = await run();
    console.log(`- ${name}`);
    return result;
  } catch (error) {
    console.log(`! ${name}: ${(error as Error).message}`);
    process.exitCode = 1;
    return null;
  }
}

const admin = await signedIn("+8801841151828");
const seller = await signedIn("+8801716399471");
const retailer = await signedIn("+8801841151827");
const customer = await signedIn("+8801851151827");

async function catalog() {
  const type = await db.query.productType.findFirst({ where: eq(productType.slug, "lpg") });
  if (!type) throw new Error("No LPG product type.");

  for (const name of new Set(CATALOG.flatMap((item) => Object.keys(item.brands)))) {
    if (!(await db.query.brand.findFirst({ where: eq(brand.name, name) }))) {
      await admin.api.brand.create({ name, slug: slugOf(name) });
    }
  }
  const brandIds = new Map((await db.query.brand.findMany()).map((row) => [row.name, row.id]));

  for (const item of CATALOG) {
    const findCategory = () => db.query.category.findFirst({ where: eq(category.slug, slugOf(item.category)) });
    if (!(await findCategory())) {
      await admin.api.category.create({ name: item.category, slug: slugOf(item.category), typeId: type.id });
      const { id: categoryId } = (await findCategory())!;
      await admin.api.adminWarehouseAssignment.assign({ warehouseId: seller.id, categoryId });
      await admin.api.adminShopCategoryAssignment.assignShopCategory({ shopId: retailer.id, categoryId });
    }
    const { id: categoryId } = (await findCategory())!;
    const subSlug = slugOf(`${item.category}-${item.sub}`);
    const findSub = () => db.query.subCategory.findFirst({ where: eq(subCategory.slug, subSlug) });
    if (!(await findSub())) await admin.api.adminSubcategory.create({ name: item.sub, slug: subSlug, categoryId });
    const { id: subCategoryId } = (await findSub())!;

    const image = `${IMAGES}/${item.image}.svg`;
    const findCore = () => db.query.coreProductIdentity.findFirst({ where: eq(coreProductIdentity.slug, slugOf(item.name)) });
    if (!(await findCore())) {
      await admin.api.adminCoreProduct.create({ name: item.name, slug: slugOf(item.name), image, categoryId, subCategoryId });
    }
    const { id: coreProductId } = (await findCore())!;
    await db.update(coreProductIdentity).set({ image }).where(eq(coreProductIdentity.id, coreProductId));

    const lines = Object.values(item.brands).flatMap((entry) => entry.lines);
    const optionIds = new Map<string, number>();
    for (const line of lines) {
      if (optionIds.has(sizeKey(line.size))) continue;
      await admin.api.adminVariantOption.create({ definition: line.size, typeId: type.id, categoryId: null, reuseExisting: true });
      const options = await db.query.variantOption.findMany({ where: eq(variantOption.typeId, type.id) });
      const match = options.find((row) => row.definition && sizeKey(row.definition as Size) === sizeKey(line.size));
      if (!match) throw new Error(`Size ${sizeKey(line.size)} was not saved`);
      optionIds.set(sizeKey(line.size), match.id);
    }

    const isCylinder = item.sub === "Cylinder";
    const publish = { status: "active" as const };
    for (const [brandName, entry] of Object.entries(item.brands)) {
      const details = {
        name: item.name,
        image: `${IMAGES}/${entry.image ?? item.image}.svg`,
        visibility: "public" as const,
        isReturnablePack: isCylinder,
        deliveryCostMethod: "per_unit" as const,
        defaultDeliveryCost: item.deliveryCost,
      };
      const brandFor = (level: "wholesale" | "retail") => ({
        brandId: brandIds.get(brandName)!,
        variants: entry.lines.map(({ size: definition, price }) => {
          const refill = price[level];
          const full = refill + (price.bottle ?? 0);
          return {
            variantOptionId: optionIds.get(sizeKey(definition))!,
            retailPrice: String(full),
            ...(price.bottle
              ? {
                  exchangeEnabled: true,
                  exchangeCreditAmount: String(price.bottle),
                  saleTypePrices: { New: String(full), Exchange: String(refill) },
                }
              : {}),
          };
        }),
      });
      await seller.api.warehouse.configureWarehouseCoreProducts({ coreProductId, details, brands: [brandFor("wholesale")], publish });
      await retailer.api.shopOwner.configureShopCoreProducts({ coreProductId, details, brands: [brandFor("retail")], publish });
      await db
        .update(product)
        .set({ image: details.image })
        .where(and(eq(product.coreProductId, coreProductId), eq(product.brandId, brandIds.get(brandName)!)));
    }
  }
}

/** The LPG lines one store sells, found by name: "Omera LPG Cylinder", "12 KG". */
async function lpgStock(ownerId: string) {
  return db
    .select({
      inventoryId: inventory.id,
      available: inventory.availableQty,
      price: inventory.retailPrice,
      variantId: productVariant.id,
      productId: product.id,
      name: product.name,
      core: coreProductIdentity.name,
      brand: brand.name,
      definition: variantOption.definition,
    })
    .from(inventory)
    .innerJoin(productVariant, eq(productVariant.id, inventory.variantId))
    .innerJoin(product, eq(product.id, productVariant.productId))
    .innerJoin(coreProductIdentity, eq(coreProductIdentity.id, product.coreProductId))
    .innerJoin(brand, eq(brand.id, product.brandId))
    .innerJoin(variantOption, eq(variantOption.id, productVariant.sourceVariantOptionId))
    .where(and(eq(inventory.ownerId, ownerId), inArray(coreProductIdentity.name, CATALOG.map((item) => item.name))));
}
type Stock = Awaited<ReturnType<typeof lpgStock>>;

async function openingStock() {
  for (const [owner, quantity, level] of [
    [seller, 1000, "cost"],
    [retailer, 40, "wholesale"],
  ] as const) {
    const empty = (await lpgStock(owner.id)).filter((row) => Number(row.available) <= 0);
    if (empty.length === 0) continue;
    const from = await db.query.supplier.findFirst({ where: eq(supplier.addedBy, owner.id) });
    const accounts = await db.query.financePaymentAccount.findMany({ where: eq(financePaymentAccount.ownerId, owner.id) });
    const cash = accounts.find((row) => row.type === "cash") ?? accounts[0];
    await owner.api.purchase.confirmManual({
      supplierId: from!.id,
      idempotencyKey: randomUUID(),
      purchaseDate: today,
      supplierInvoiceNo: "LPG-1001",
      note: "Opening LPG stock",
      paidAmount: 10_000,
      paymentAccountId: cash!.id,
      paymentMethod: "cash",
      items: empty.map((row) => {
        const line = CATALOG.find((item) => item.name === row.core)!.brands[row.brand]!.lines.find(
          (entry) => sizeKey(entry.size) === sizeKey(row.definition as Size),
        )!;
        return { inventoryId: row.inventoryId, quantity, unitCost: line.price[level] + (line.price.bottle ?? 0) };
      }),
    });
  }
}

// ── Orders ──────────────────────────────────────────────────────
const find = (stock: Stock, name: string, value: string) => {
  const row = stock.find((entry) => entry.name === name && (entry.definition as { value?: string }).value === value);
  if (!row) throw new Error(`${name} ${value} is not in this store`);
  return row;
};
const latestOrder = async (userId: string) =>
  (await db.query.order.findFirst({ where: eq(order.userId, userId), orderBy: [desc(order.id)] }))!;
const invoiceOf = async (orderId: number) =>
  (await db.query.invoice.findFirst({ where: eq(invoice.orderId, orderId), orderBy: [desc(invoice.id)] }))!;

type CartLine = [name: string, size: string, quantity: number, mode?: "new" | "exchange"];

async function consumerOrder(stock: Stock, lines: CartLine[]) {
  for (const [index, [name, value, quantity, mode]] of lines.entries()) {
    const row = find(stock, name, value);
    await customer.api.customer.addToCart({
      productId: row.productId,
      variantId: row.variantId,
      shopId: retailer.id,
      quantity,
      purchaseMode: "direct",
      ...(mode ? { cylinderSaleMode: mode } : {}),
      replaceCart: index === 0,
    });
  }
  await customer.api.customer.placeOrder({
    shippingInfo: { name: "Test Customer", phone: "01851151827", address: "Flat 5B, Section 11, Mirpur, Dhaka", city: "Dhaka", area: "Mirpur", lat: "23.8190", lng: "90.3655" },
    paymentMethod: "cash_on_delivery",
  });
  return latestOrder(customer.id);
}

/** A rider of the retailer's; each open trip needs its own. */
async function rider(phone: string, name: string) {
  if (!(await db.query.user.findFirst({ where: eq(user.phoneNumber, phone) }))) {
    const { internalAdapter } = await auth.$context;
    const made = await internalAdapter.createUser({
      name, email: getPhoneAuthEmail(phone), emailVerified: false, phoneNumber: phone, phoneNumberVerified: true, role: "deliveryman",
    });
    await db.update(user).set({ shopId: retailer.id }).where(eq(user.id, made.id));
  }
  return signedIn(phone);
}

const shop = retailer.api.shopOwner;
async function invoiced(stock: Stock, lines: CartLine[], fulfillmentMode: "delivery" | "self_pickup" = "delivery") {
  const placed = await consumerOrder(stock, lines);
  await shop.acceptIncomingOrder({ orderId: placed.id });
  await shop.createIncomingOrderInvoice({ orderId: placed.id, fulfillmentMode });
  return invoiceOf(placed.id);
}
async function onTheWay(stock: Stock, lines: CartLine[], by: Awaited<ReturnType<typeof rider>>) {
  const bill = await invoiced(stock, lines);
  await shop.createIncomingDeliveryGroup({ orderId: bill.orderId!, groupName: `LPG ${by.row.name}`, vehicleType: "van" });
  const link = await db.query.deliveryGroupInvoice.findFirst({ where: eq(deliveryGroupInvoice.invoiceId, bill.id) });
  if (!link) throw new Error("The invoice has no delivery group");
  await shop.assignIncomingDeliveryman({ groupId: link.groupId, deliverymanId: by.id });
  await by.api.deliveryman.startDelivery({ id: link.groupId });
  return { bill, link: (await db.query.deliveryGroupInvoice.findFirst({ where: eq(deliveryGroupInvoice.id, link.id) }))! };
}

async function consumerOrders() {
  const stock = await lpgStock(retailer.id);
  const B = "Bashundhara LPG Cylinder";
  const O = "Omera LPG Cylinder";

  await step("Consumer: delivered, a full new connection (5 products)", async () => {
    const bill = await invoiced(stock, [[B, "12", 1, "new"], ["Walton Double Burner Stove", "LPG", 1], ["IGT Gas Regulator", "22 MM", 1], ["RFL Gas Hose Pipe", "6 FT", 1], ["RFL Hose Clamp", "Standard", 2]]);
    await shop.completeIncomingInvoice({ invoiceId: bill.id, handoffBalancePaid: true, handoffPaymentMethod: "cash" });
  });
  await step("Consumer: picked up at the shop, refill", async () => {
    const bill = await invoiced(stock, [["Jamuna LPG Cylinder", "12", 1, "exchange"]], "self_pickup");
    const items = await db.query.orderItem.findMany({ where: eq(orderItem.orderId, bill.orderId!) });
    await shop.verifyIncomingSelfPickup({
      invoiceId: bill.id, otp: bill.completionOtp!, handoffBalancePaid: true, handoffPaymentMethod: "cash",
      acceptedReturns: items.map((item) => ({ orderItemId: item.id, quantity: item.quantity })),
    });
  });
  await step("Consumer: returned, nobody at home", async () => {
    const bill = await invoiced(stock, [["TotalGaz LPG Cylinder", "12", 1, "exchange"]]);
    await shop.cancelIncomingInvoice({ invoiceId: bill.id, reason: "Customer was not home" });
  });
  await step("Consumer: cancelled by the customer", async () => {
    const placed = await consumerOrder(stock, [["RFL Single Burner Stove", "LPG", 1]]);
    await customer.api.customer.cancelOrder({ orderId: placed.id });
  });
  await step("Consumer: rejected by the shop", async () => {
    const placed = await consumerOrder(stock, [[O, "45", 1, "exchange"]]);
    await shop.rejectIncomingOrder({ orderId: placed.id, approvalNote: "45 KG is out of stock today" });
  });
  await step("Consumer: delivery failed", async () => {
    const by = await rider("+8801700002201", "Rubel Hossain");
    const { link } = await onTheWay(stock, [["Beximco LPG Cylinder", "12", 1, "exchange"]], by);
    await by.api.deliveryman.markFailed({ deliveryInvoiceId: link.id, failedReason: "Phone switched off" });
  });
  await step("Consumer: ready for pickup", () => invoiced(stock, [[O, "5.5", 1, "new"], ["RFL Gas Regulator", "20 MM", 1]], "self_pickup"));
  await step("Consumer: out for delivery", async () => {
    const by = await rider("+8801700002202", "Sohel Rana");
    await onTheWay(stock, [[B, "12", 1, "exchange"], ["RFL Hose Clamp", "Standard", 2]], by);
  });
  await step("Consumer: invoiced, waiting for a rider", () => invoiced(stock, [["TotalGaz LPG Cylinder", "33", 1, "exchange"]]));
  await step("Consumer: accepted with less than ordered", async () => {
    const placed = await consumerOrder(stock, [[O, "35", 3, "exchange"], ["RFL Gas Hose Pipe", "10 FT", 1]]);
    const items = await db.query.orderItem.findMany({ where: eq(orderItem.orderId, placed.id) });
    await shop.acceptIncomingOrder({
      orderId: placed.id,
      items: items.map((item) => ({ itemId: item.id, approvedQty: item.quantity === 3 ? 2 : item.quantity })),
      approvalNote: "Only 2 left, the rest next week",
    });
  });
  await step("Consumer: accepted", async () => {
    const placed = await consumerOrder(stock, [["Fresh LPG Cylinder", "12", 2, "exchange"]]);
    await shop.acceptIncomingOrder({ orderId: placed.id });
  });
  await step("Consumer: placed, new cylinder, regulator and hose", () => consumerOrder(stock, [[O, "12", 1, "new"], ["RFL Gas Regulator", "22 MM", 1], ["RFL Gas Hose Pipe", "6 FT", 1]]));
  await step("Consumer: placed, refill", () => consumerOrder(stock, [[B, "12", 1, "exchange"]]));
}

async function retailerOrders() {
  const stock = await lpgStock(seller.id);
  const place = async (lines: CartLine[]) => {
    await shop.placeWarehouseOrder({
      warehouseSlug: seller.row.warehouseSlug!,
      items: lines.map(([name, value, quantity, mode]) => ({
        variantId: find(stock, name, value).variantId,
        quantity,
        ...(mode ? { cylinderSaleMode: mode } : {}),
      })),
      shippingName: "Mirpur Bazar Store", shippingPhone: "01841151827",
      shippingAddress: "House 4, Road 2, Section 10, Mirpur, Dhaka", shippingCity: "Dhaka", shippingArea: "Mirpur", lat: "23.8069", lng: "90.3687",
    });
    return latestOrder(retailer.id);
  };
  const accept = (orderId: number) => seller.api.warehouse.reviewOrder({ orderId, decision: "accept" });
  await step("Retailer: delivered", async () => {
    const placed = await place([["Bashundhara LPG Cylinder", "12", 10, "exchange"], ["Omera LPG Cylinder", "12", 10, "exchange"]]);
    await accept(placed.id);
    await seller.api.warehouse.createFullDispatchInvoice({ orderId: placed.id });
    const bill = await invoiceOf(placed.id);
    await seller.api.warehouse.configureDispatchFulfillment({ invoiceId: bill.id, fulfillmentMode: "delivery" });
    await seller.api.warehouse.completeInvoice({ invoiceId: bill.id });
  });
  await step("Retailer: part invoiced", async () => {
    const placed = await place([["Beximco LPG Cylinder", "12", 8, "exchange"], ["IGT Gas Regulator", "22 MM", 12]]);
    await accept(placed.id);
    const [first] = await db.query.orderItem.findMany({ where: eq(orderItem.orderId, placed.id) });
    await seller.api.warehouse.createPartialDispatchInvoice({ orderId: placed.id, items: [{ orderItemId: first!.id, quantity: 4 }] });
  });
  await step("Retailer: accepted", async () => accept((await place([["TotalGaz LPG Cylinder", "33", 5, "exchange"]])).id));
  await step("Retailer: placed", () => place([["Omera LPG Cylinder", "35", 6, "new"], ["RFL Gas Hose Pipe", "6 FT", 20], ["RFL Hose Clamp", "Standard", 50]]));
}

if (await step("LPG categories, products and prices in both stores", async () => (await catalog(), true))) {
  await step("Opening stock for every LPG product", openingStock);
  if (ordersFlag) {
    await consumerOrders();
    await retailerOrders();
  }
}
process.exit();
