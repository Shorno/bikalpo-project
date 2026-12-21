import type { FulfillmentMode } from "@bikalpo-project/db/fulfillment";

export type WarehouseStorefrontOrderMode = "retailer" | "w2w";
export type WarehouseStorefrontSaleMode = "new" | "exchange";
export type WarehouseStorefrontViewMode =
  | "login-only"
  | "shop-owner"
  | "warehouse-to-warehouse"
  | "view-only";

export function resolveWarehouseStorefrontBuyerContext(
  role: string | undefined,
  /** A wholesaler on its own store can't order from itself. */
  isOwnStore: boolean,
): {
  viewMode: WarehouseStorefrontViewMode;
  orderMode: WarehouseStorefrontOrderMode | null;
} {
  if (role === "shop_owner") {
    return { viewMode: "shop-owner", orderMode: "retailer" };
  }
  // A wholesaler orders from any other wholesaler with no approval, as a
  // retailer does (user, 2026-12-15).
  if (role === "warehouse") {
    return isOwnStore
      ? { viewMode: "view-only", orderMode: null }
      : { viewMode: "warehouse-to-warehouse", orderMode: "w2w" };
  }
  return { viewMode: "login-only", orderMode: null };
}

export function getWarehouseStorefrontCheckoutTarget(
  mode: WarehouseStorefrontOrderMode,
) {
  return mode === "retailer"
    ? ("shop_owner.placeWarehouseOrder" as const)
    : ("warehouse.placeWarehouseSupplierOrder" as const);
}

export interface WarehouseStorefrontCartItem {
  variantId: number;
  inventoryId: number;
  productName: string;
  image: string;
  sku: string;
  unitLabel: string;
  price: string;
  quantity: number;
  fulfillmentMode?: FulfillmentMode;
  supplyMode?: FulfillmentMode;
  targetVariantId?: number | null;
  canExchange?: boolean;
  cylinderSaleMode?: WarehouseStorefrontSaleMode;
}

export function warehouseCartLineKey(
  variantId: number,
  cylinderSaleMode?: WarehouseStorefrontSaleMode | string | null,
) {
  return `${variantId}:${cylinderSaleMode ?? "new"}`;
}

export function getWarehouseStorefrontCartKey(
  mode: WarehouseStorefrontOrderMode,
  userId: string | null | undefined,
  warehouseSlug: string,
) {
  if (!userId || !warehouseSlug) return null;

  const prefix =
    mode === "retailer" ? "retailer-warehouse-cart" : "warehouse-supplier-cart";
  return `${prefix}:${userId}:${warehouseSlug}`;
}

export function readWarehouseStorefrontCart(storageKey: string | null) {
  if (!storageKey || typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as WarehouseStorefrontCartItem[])
      : [];
  } catch {
    return [];
  }
}

export function writeWarehouseStorefrontCart(
  storageKey: string | null,
  cart: WarehouseStorefrontCartItem[],
) {
  if (!storageKey || typeof window === "undefined") return;
  window.localStorage.setItem(storageKey, JSON.stringify(cart));
}

/** Stock never limits a cart (client 2026-12-21, item 19). */
export function mergeWarehouseStorefrontCart(
  cart: WarehouseStorefrontCartItem[],
  item: Omit<WarehouseStorefrontCartItem, "quantity">,
  quantity: number,
  existingIncrement = 1,
) {
  const requestedQuantity = Math.max(1, Number(quantity) || 1);
  const lineKey = warehouseCartLineKey(item.variantId, item.cylinderSaleMode);
  const existing = cart.find(
    (entry) =>
      warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode) === lineKey,
  );

  if (existing) {
    const nextQuantity = existing.quantity + Math.max(1, existingIncrement);
    return cart.map((entry) =>
      warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode) === lineKey
        ? { ...entry, ...item, quantity: nextQuantity }
        : entry,
    );
  }

  return [...cart, { ...item, quantity: requestedQuantity }];
}

export function updateWarehouseStorefrontCartQuantity(
  cart: WarehouseStorefrontCartItem[],
  variantId: number,
  delta: number,
  cylinderSaleMode: WarehouseStorefrontSaleMode = "new",
) {
  const lineKey = warehouseCartLineKey(variantId, cylinderSaleMode);

  return cart
    .map((entry) => {
      if (
        warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode) !==
        lineKey
      ) {
        return entry;
      }

      return { ...entry, quantity: Math.max(0, entry.quantity + delta) };
    })
    .filter((entry) => entry.quantity > 0);
}

/**
 * Changes a line's size or New/Exchange in place. When the cart already has
 * that size and type, the two lines become one.
 */
export function replaceWarehouseStorefrontCartLine(
  cart: WarehouseStorefrontCartItem[],
  lineKey: string,
  change: Partial<WarehouseStorefrontCartItem>,
) {
  const keyOf = (entry: WarehouseStorefrontCartItem) =>
    warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode);
  const current = cart.find((entry) => keyOf(entry) === lineKey);
  if (!current) return cart;
  const next = { ...current, ...change };
  const nextKey = keyOf(next);
  if (nextKey === lineKey) {
    return cart.map((entry) => (entry === current ? next : entry));
  }
  const twin = cart.find((entry) => keyOf(entry) === nextKey);
  if (!twin) return cart.map((entry) => (entry === current ? next : entry));
  return cart
    .filter((entry) => entry !== current)
    .map((entry) =>
      entry === twin
        ? { ...entry, quantity: entry.quantity + next.quantity }
        : entry,
    );
}

export function removeWarehouseStorefrontCartItem(
  cart: WarehouseStorefrontCartItem[],
  variantId: number,
  cylinderSaleMode: WarehouseStorefrontSaleMode = "new",
) {
  const lineKey = warehouseCartLineKey(variantId, cylinderSaleMode);
  return cart.filter(
    (entry) =>
      warehouseCartLineKey(entry.variantId, entry.cylinderSaleMode) !== lineKey,
  );
}
