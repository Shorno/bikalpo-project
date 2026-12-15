import assert from "node:assert/strict";
import test from "node:test";
import {
  getWarehouseStorefrontCheckoutTarget,
  resolveWarehouseStorefrontBuyerContext,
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
