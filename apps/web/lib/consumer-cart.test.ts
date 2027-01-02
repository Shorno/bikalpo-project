import assert from "node:assert/strict";
import test from "node:test";
import {
  addLine,
  addLines,
  adoptSaved,
  type CartItem,
  cartMode,
  cartSyncLines,
  moveCartLines,
  needsCartReplaced,
  refreshLines,
  removeLine,
  reorderLines,
  setLineQuantity,
  setLineSaleMode,
  setLineSize,
  stepQuantity,
} from "./consumer-cart";

const add = (
  items: CartItem[],
  productId: number,
  extra: Partial<Parameters<typeof addLine>[1]> = {},
) =>
  addLine(items, {
    productId,
    variantId: productId * 10,
    shopId: "shop",
    quantity: 1,
    saleMode: "new",
    preview: {
      name: `Product ${productId}`,
      image: "",
      size: "12KG",
      price: 2000,
      exchange: { enabled: true, creditAmount: 500 },
    },
    ...extra,
  });
const products = (items: CartItem[]) => items.map((item) => item.productId);
const cart = () => add(add(add([], 1), 2), 3);

test("a new product goes on top and nothing moves a line after that", () => {
  let items = cart();
  assert.deepEqual(products(items), [3, 2, 1]);
  const oldest = items[2]!.id;
  items = setLineQuantity(items, oldest, 7);
  assert.deepEqual(products(items), [3, 2, 1]);
  items = setLineSaleMode(items, oldest, "exchange");
  assert.deepEqual(products(items), [3, 2, 1]);
  // Adding it again only raises its quantity.
  items = add(items, 1, { saleMode: "exchange", quantity: 2 });
  assert.deepEqual(products(items), [3, 2, 1]);
  assert.equal(items[2]!.quantity, 9);
  assert.equal(new Set(items.map((item) => item.id)).size, 3);
});

test("New and Exchange change the price at once", () => {
  const [line] = add([], 1);
  const [exchanged] = setLineSaleMode([line!], line!.id, "exchange");
  assert.equal(exchanged!.price, 1500);
  assert.equal(exchanged!.cylinderSale?.expectedReturnQty, 1);
  const [more] = setLineQuantity([exchanged!], line!.id, 4);
  assert.equal(more!.cylinderSale?.expectedReturnQty, 4);
  assert.equal(setLineSaleMode([more!], line!.id, "new")[0]!.price, 2000);
});

test("another size takes its own price and joins a line it now equals", () => {
  const sizes = [
    {
      variantId: 10,
      label: "12KG",
      productCodes: { new: "0401010100101", exchange: "0401010100102" },
      price: 2000,
      exchangeEnabled: true,
      exchangeCreditAmount: 500,
      orderRules: null,
    },
    {
      variantId: 11,
      label: "25KG",
      productCodes: { new: "0401010100201", exchange: null },
      price: 4000,
      exchangeEnabled: false,
      exchangeCreditAmount: 0,
      orderRules: null,
    },
  ];
  const items = add(add(add([], 1, { variantId: 11, quantity: 3 }), 2), 1, {
    saleMode: "exchange",
    quantity: 2,
  }).map((item) => ({ ...item, sizeOptions: sizes }));
  const changed = setLineSize(items, items[0]!.id, 11);
  assert.deepEqual(products(changed), [1, 2]);
  assert.equal(changed[0]!.quantity, 5);
  assert.equal(changed[0]!.price, 4000);
  assert.equal(changed[0]!.sizeLabel, "25KG");
  assert.equal(changed[0]!.productCodes?.new, "0401010100201");
  assert.equal(changed[0]!.cylinderSale?.mode, "new");
});

test("a quantity has no limit but the retailer's own rules", () => {
  assert.equal(stepQuantity(9999, 10000, null), 10000);
  const rules = { minimum: 2, maximum: 8, increment: 3 };
  assert.equal(stepQuantity(2, 3, rules), 5);
  assert.equal(stepQuantity(5, 4, rules), 2);
  assert.equal(stepQuantity(2, 1, rules), 2);
  assert.equal(stepQuantity(8, 9, rules), 8);
  assert.deepEqual(products(setLineQuantity(cart(), -2, 0)), [3, 1]);
  assert.deepEqual(products(removeLine(cart(), -1)), [3, 2]);
});

test("one cart holds one retailer or open-order products", () => {
  assert.equal(cartMode([]), null);
  assert.equal(cartMode(cart()), "direct");
  assert.equal(cartMode(add([], 1, { shopId: null })), "open_order");
  assert.equal(needsCartReplaced(cart(), "shop"), false);
  assert.equal(needsCartReplaced(cart(), "other"), true);
  assert.equal(needsCartReplaced(cart(), null), true);
  assert.equal(needsCartReplaced([], "other"), false);
});

test("the saved cart keeps this browser's ids, and later edits win over it", () => {
  const sent = cart();
  const saved = sent.map((item, index) => ({
    ...item,
    id: 100 - index,
    price: 1900,
    currentPrice: 1900,
    productCodes: { new: "0202011700300", exchange: null },
    cylinderSale: { ...item.cylinderSale!, newUnitPrice: 1900 },
  }));
  assert.deepEqual(
    adoptSaved(sent, saved).map((item) => item.id),
    sent.map((item) => item.id),
  );
  const edited = setLineQuantity(removeLine(sent, sent[1]!.id), sent[2]!.id, 6);
  const refreshed = refreshLines(edited, saved);
  assert.deepEqual(products(refreshed), [3, 1]);
  assert.equal(refreshed[1]!.quantity, 6);
  assert.equal(refreshed[1]!.price, 1900);
  assert.equal(refreshed[1]!.productCodes?.new, "0202011700300");
});

test("sends the cart newest first", () => {
  assert.deepEqual(
    cartSyncLines(add(add([], 1), 2, { saleMode: "exchange" })),
    [
      {
        productId: 2,
        variantId: 20,
        shopId: "shop",
        quantity: 1,
        cylinderSaleMode: "exchange",
      },
      {
        productId: 1,
        variantId: 10,
        shopId: "shop",
        quantity: 1,
        cylinderSaleMode: "new",
      },
    ],
  );
});

test("reorders a past order on top of the cart, without sizes that are gone", () => {
  const past = {
    productName: "Omera",
    productImage: "omera.jpg",
    productSize: "12 KG",
    quantity: 3,
    unitPrice: "1300.00",
    newUnitPrice: "1600.00",
    exchangeCreditAmount: "300.00",
    cylinderSaleMode: "exchange" as const,
  };
  const lines = reorderLines("shop", [
    { ...past, productId: 8, variantId: 80 },
    { ...past, productId: 9, variantId: null },
    { ...past, productId: 7, variantId: 70, cylinderSaleMode: "new" },
  ]);
  const cart = addLines(add([], 1), lines);
  assert.deepEqual(products(cart), [8, 7, 1]);
  assert.deepEqual(
    cart.map((item) => [item.quantity, item.price]).slice(0, 2),
    [
      [3, 1300],
      [3, 1600],
    ],
  );
  assert.ok(cart.every((item) => item.shopId === "shop"));
});

test("moves the cart to a seller's own products, in the same order", () => {
  const open = add(add([], 1, { shopId: null, quantity: 2 }), 2, {
    shopId: null,
  });
  const moved = moveCartLines(open, "shop-9", (item) =>
    item.productId === 1 ? { productId: 51, variantId: 510 } : null,
  );
  assert.deepEqual(
    moved.map((item) => [item.productId, item.variantId, item.shopId]),
    [[51, 510, "shop-9"]],
  );
  assert.equal(moved[0]?.quantity, 2);
  const all = moveCartLines(open, "shop-9", (item) => ({
    productId: item.productId + 50,
    variantId: item.productId + 500,
  }));
  assert.deepEqual(
    all.map((item) => item.productId),
    open.map((item) => item.productId + 50),
  );
});
