import assert from "node:assert/strict";
import test from "node:test";
import {
  getWarehouseStorefrontCheckoutTarget,
  mergeWarehouseStorefrontCart,
  replaceWarehouseStorefrontCartLine,
  resolveWarehouseStorefrontBuyerContext,
  updateWarehouseStorefrontCartQuantity,
  type WarehouseStorefrontCartItem,
} from "./warehouse-storefront-cart";

test("Shop Owner storefront buyers retain the retailer-to-warehouse flow", () => {
  assert.deepEqual(
    resolveWarehouseStorefrontBuyerContext("shop_owner", false),
    {
      viewMode: "shop-owner",
      orderMode: "retailer",
    },
  );
  assert.equal(
    getWarehouseStorefrontCheckoutTarget("retailer"),
    "shop_owner.placeWarehouseOrder",
  );
});

test("Warehouse Owners order from other wholesalers with no approval", () => {
  assert.deepEqual(resolveWarehouseStorefrontBuyerContext("warehouse", false), {
    viewMode: "warehouse-to-warehouse",
    orderMode: "w2w",
  });
  assert.equal(
    getWarehouseStorefrontCheckoutTarget("w2w"),
    "warehouse.placeWarehouseSupplierOrder",
  );
});

test("a Warehouse Owner on its own store and guests cannot enter an order flow", () => {
  assert.deepEqual(resolveWarehouseStorefrontBuyerContext("warehouse", true), {
    viewMode: "view-only",
    orderMode: null,
  });
  assert.deepEqual(resolveWarehouseStorefrontBuyerContext(undefined, false), {
    viewMode: "login-only",
    orderMode: null,
  });
});

const line = (
  variantId: number,
  quantity: number,
  cylinderSaleMode: "new" | "exchange" = "new",
): WarehouseStorefrontCartItem => ({
  variantId,
  inventoryId: variantId,
  productName: "Omera LPG Gas Cylinder",
  image: "",
  sku: "",
  unitLabel: "12 KG cylinder",
  price: "1530",
  quantity,
  cylinderSaleMode,
});

test("stock never limits the quantity", () => {
  const { quantity: _quantity, ...item } = line(1, 1);
  const added = mergeWarehouseStorefrontCart([], item, 500);
  assert.equal(added[0]?.quantity, 500);
  assert.equal(
    updateWarehouseStorefrontCartQuantity(added, 1, 5)[0]?.quantity,
    505,
  );
  assert.deepEqual(updateWarehouseStorefrontCartQuantity(added, 1, -500), []);
});

test("changing a line's size keeps its place, or joins the line that has it", () => {
  const cart = [line(1, 2, "exchange"), line(2, 3)];
  assert.deepEqual(
    replaceWarehouseStorefrontCartLine(cart, "1:exchange", {
      variantId: 3,
      inventoryId: 3,
    }),
    [line(3, 2, "exchange"), line(2, 3)],
  );
  assert.deepEqual(
    replaceWarehouseStorefrontCartLine(cart, "1:exchange", {
      variantId: 2,
      cylinderSaleMode: "new",
    }),
    [line(2, 5)],
  );
});
