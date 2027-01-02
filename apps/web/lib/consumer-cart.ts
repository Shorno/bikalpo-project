/**
 * The consumer's cart as the browser holds it: every change is worked out
 * here, without asking the server (user 2026-12-23). Lines are newest first,
 * and a line never moves once it is in the cart.
 */
export type CartSaleMode = "new" | "exchange";

/** What the retailer set for one size; never its stock. */
export interface CartOrderRules {
  minimum: number;
  maximum: number | null;
  increment: number;
}

/** One size's 13-digit Product ID, as New and as Exchange. */
export type CartProductCodes = Record<CartSaleMode, string | null>;

export interface CartSizeOption {
  variantId: number;
  label: string;
  productCodes: CartProductCodes;
  /** The New price; Exchange takes the credit off it. */
  price: number;
  exchangeEnabled: boolean;
  exchangeCreditAmount: number;
  orderRules: CartOrderRules | null;
}

export interface CartItem {
  id: number;
  productId: number;
  variantId?: number | null;
  name: string;
  slug: string;
  categorySlug?: string;
  price: number;
  currentPrice: number;
  image: string;
  size: string;
  /** The name without its size, for the cart's Product column. */
  productName: string;
  /** Its Product ID, as on the product page; null until the cart is saved. */
  productCodes: CartProductCodes | null;
  sizeLabel: string;
  sizeOptions: CartSizeOption[];
  orderRules: CartOrderRules | null;
  /** The store's User ID. */
  shopCode: string | null;
  quantity: number;
  inStock: boolean;
  shopId?: string | null;
  shopName?: string | null;
  shopSlug?: string | null;
  cylinderSale?: {
    exchangeEnabled: boolean;
    mode: CartSaleMode;
    defaultMode: CartSaleMode;
    exchangeCreditAmount: number;
    newUnitPrice: number;
    effectiveUnitPrice: number;
    expectedReturnQty: number;
    selectionValid: boolean;
  } | null;
}

/** What the page already shows of a product, for its line until it is saved. */
export interface CartLinePreview {
  name: string;
  image: string;
  size: string;
  /** The New price. */
  price: number;
  /** null when the product is sold without New / Exchange. */
  exchange: { enabled: boolean; creditAmount: number } | null;
}

export interface NewCartLine {
  productId: number;
  variantId: number;
  shopId: string | null;
  quantity: number;
  saleMode: CartSaleMode;
  preview?: CartLinePreview;
}

type LineIdentity = Pick<CartItem, "productId" | "variantId"> & {
  shopId?: string | null;
  cylinderSale?: { mode: CartSaleMode } | null;
};

function identity(line: LineIdentity) {
  return [
    line.productId,
    line.variantId ?? "base",
    line.shopId ?? "open",
    line.cylinderSale?.mode ?? "new",
  ].join(":");
}

/** The mode every line shares; null for an empty cart. */
export function cartMode(items: readonly CartItem[]) {
  if (items.length === 0) return null;
  const shops = new Set(items.map((item) => item.shopId ?? null));
  if (shops.size > 1) return null;
  return shops.has(null) ? ("open_order" as const) : ("direct" as const);
}

/** A cart holds one retailer's products, or open-order products. */
export function needsCartReplaced(
  items: readonly CartItem[],
  shopId: string | null,
) {
  return items.some((item) => (item.shopId ?? null) !== shopId);
}

function reprice(item: CartItem): CartItem {
  const sale = item.cylinderSale;
  if (!sale) return item;
  const exchanged = sale.mode === "exchange" && sale.exchangeEnabled;
  const price = exchanged
    ? Math.max(0, sale.newUnitPrice - sale.exchangeCreditAmount)
    : sale.newUnitPrice;
  return {
    ...item,
    price,
    cylinderSale: {
      ...sale,
      effectiveUnitPrice: price,
      expectedReturnQty: exchanged ? item.quantity : 0,
      selectionValid: sale.mode !== "exchange" || sale.exchangeEnabled,
    },
  };
}

/** Puts an edited line back in its place, taking in a line it now equals. */
function putBack(items: readonly CartItem[], edited: CartItem) {
  const key = identity(edited);
  const twin = items.find(
    (item) => item.id !== edited.id && identity(item) === key,
  );
  const line = reprice(
    twin ? { ...edited, quantity: edited.quantity + twin.quantity } : edited,
  );
  return items
    .filter((item) => item !== twin)
    .map((item) => (item.id === edited.id ? line : item));
}

/** A new product goes on top; one already in the cart stays where it is. */
export function addLine(
  items: readonly CartItem[],
  line: NewCartLine,
): CartItem[] {
  const key = identity({ ...line, cylinderSale: { mode: line.saleMode } });
  const existing = items.find((item) => identity(item) === key);
  if (existing) {
    return putBack(items, {
      ...existing,
      quantity: existing.quantity + line.quantity,
    });
  }
  const { preview } = line;
  const exchange = preview?.exchange ?? null;
  const price = preview?.price ?? 0;
  const added = reprice({
    // Saved lines have positive ids.
    id: Math.min(0, ...items.map((item) => item.id)) - 1,
    productId: line.productId,
    variantId: line.variantId,
    name: preview?.name ?? "",
    slug: "",
    price,
    currentPrice: price,
    image: preview?.image ?? "",
    size: preview?.size ?? "",
    productName: preview?.name ?? "",
    productCodes: null,
    sizeLabel: preview?.size ?? "",
    sizeOptions: [],
    orderRules: null,
    shopCode: null,
    quantity: line.quantity,
    inStock: true,
    shopId: line.shopId,
    shopName: null,
    shopSlug: null,
    cylinderSale:
      exchange || line.saleMode === "exchange"
        ? {
            exchangeEnabled: exchange?.enabled ?? line.saleMode === "exchange",
            mode: line.saleMode,
            defaultMode: exchange?.enabled ? "exchange" : "new",
            exchangeCreditAmount: exchange?.creditAmount ?? 0,
            newUnitPrice: price,
            effectiveUnitPrice: price,
            expectedReturnQty: 0,
            selectionValid: true,
          }
        : null,
  });
  return [added, ...items];
}

/** Several products at once; they keep their own order, on top of the cart. */
export function addLines(
  items: readonly CartItem[],
  lines: readonly NewCartLine[],
): CartItem[] {
  return lines.reduceRight<CartItem[]>(addLine, [...items]);
}

/** A line of a past order. */
export interface PastOrderItem {
  productId: number;
  variantId: number | null;
  productName: string;
  productImage: string;
  productSize: string;
  quantity: number;
  unitPrice: string | number;
  newUnitPrice: string | number | null;
  exchangeCreditAmount: string | number;
  cylinderSaleMode: CartSaleMode;
}

/**
 * A past order as new cart lines, from the same retailer. A product whose size no longer exists is left out. The prices only
 * show until the cart is saved, which prices it as of today.
 */
export function reorderLines(
  shopId: string | null,
  items: readonly PastOrderItem[],
): NewCartLine[] {
  return items.flatMap((item) =>
    item.variantId == null
      ? []
      : [
          {
            productId: item.productId,
            variantId: item.variantId,
            shopId,
            quantity: item.quantity,
            saleMode: item.cylinderSaleMode,
            preview: {
              name: item.productName,
              image: item.productImage,
              size: item.productSize,
              price: Number(item.newUnitPrice ?? item.unitPrice),
              exchange:
                item.cylinderSaleMode === "exchange"
                  ? {
                      enabled: true,
                      creditAmount: Number(item.exchangeCreditAmount),
                    }
                  : null,
            },
          },
        ],
  );
}

/**
 * The same cart from another seller, or as an open order (null). A product
 * without a match there is left out. Prices follow once the cart is saved.
 */
export function moveCartLines(
  items: readonly CartItem[],
  shopId: string | null,
  productFor: (
    item: CartItem,
  ) => { productId: number; variantId: number } | null,
): CartItem[] {
  return addLines(
    [],
    items.flatMap((item) => {
      const product = productFor(item);
      if (!product) return [];
      const sale = item.cylinderSale;
      return [
        {
          ...product,
          shopId,
          quantity: item.quantity,
          saleMode: sale?.mode ?? "new",
          preview: {
            name: item.productName || item.name,
            image: item.image,
            size: item.sizeLabel || item.size,
            price: sale?.newUnitPrice ?? item.price,
            exchange: sale
              ? {
                  enabled: sale.exchangeEnabled,
                  creditAmount: sale.exchangeCreditAmount,
                }
              : null,
          },
        },
      ];
    }),
  );
}

/**
 * One step up or down, in the retailer's increment and between its smallest
 * and largest order. Returns the current quantity when the step isn't allowed.
 */
export function stepQuantity(
  current: number,
  requested: number,
  rules: CartOrderRules | null,
) {
  if (!rules || requested === current) return requested;
  const next =
    requested > current
      ? Math.max(requested, current + rules.increment)
      : Math.min(requested, current - rules.increment);
  if (next < rules.minimum) return current;
  if (rules.maximum != null && next > rules.maximum) return current;
  return next;
}

export function setLineQuantity(
  items: readonly CartItem[],
  id: number,
  quantity: number,
): CartItem[] {
  if (quantity <= 0) return removeLine(items, id);
  return items.map((item) =>
    item.id === id ? reprice({ ...item, quantity }) : item,
  );
}

export function setLineSaleMode(
  items: readonly CartItem[],
  id: number,
  mode: CartSaleMode,
): CartItem[] {
  const item = items.find((line) => line.id === id);
  if (!item?.cylinderSale) return [...items];
  return putBack(items, {
    ...item,
    cylinderSale: { ...item.cylinderSale, mode },
  });
}

export function setLineSize(
  items: readonly CartItem[],
  id: number,
  variantId: number,
): CartItem[] {
  const item = items.find((line) => line.id === id);
  const size = item?.sizeOptions.find((entry) => entry.variantId === variantId);
  if (!item || !size) return [...items];
  const sale = item.cylinderSale;
  // A size not sold as Exchange is bought as New.
  const mode =
    sale?.mode === "exchange" && size.exchangeEnabled ? "exchange" : "new";
  return putBack(items, {
    ...item,
    variantId,
    name: item.productName,
    productCodes: size.productCodes,
    size: size.label,
    sizeLabel: size.label,
    price: size.price,
    currentPrice: size.price,
    orderRules: size.orderRules,
    quantity: Math.max(item.quantity, size.orderRules?.minimum ?? 1),
    cylinderSale:
      sale || size.exchangeEnabled
        ? {
            exchangeEnabled: size.exchangeEnabled,
            mode,
            defaultMode: size.exchangeEnabled ? "exchange" : "new",
            exchangeCreditAmount: size.exchangeCreditAmount,
            newUnitPrice: size.price,
            effectiveUnitPrice: size.price,
            expectedReturnQty: 0,
            selectionValid: true,
          }
        : null,
  });
}

export function removeLine(items: readonly CartItem[], id: number) {
  return items.filter((item) => item.id !== id);
}

/** The saved cart, its lines keeping the ids the page already uses. */
export function adoptSaved(
  items: readonly CartItem[],
  saved: readonly CartItem[],
): CartItem[] {
  const idByLine = new Map(items.map((item) => [identity(item), item.id]));
  return saved.map((line) => ({
    ...line,
    id: idByLine.get(identity(line)) ?? line.id,
  }));
}

/**
 * Prices, names and sizes from the saved cart for a cart edited since it was
 * sent: the buyer's lines, order and quantities stay.
 */
export function refreshLines(
  items: readonly CartItem[],
  saved: readonly CartItem[],
): CartItem[] {
  const savedByLine = new Map(saved.map((line) => [identity(line), line]));
  return items.map((item) => {
    const line = savedByLine.get(identity(item));
    return line
      ? reprice({ ...line, id: item.id, quantity: item.quantity })
      : item;
  });
}

/** What the server needs to save and price the cart. */
export function cartSyncLines(items: readonly CartItem[]) {
  return items.flatMap((item) =>
    item.variantId == null
      ? []
      : [
          {
            productId: item.productId,
            variantId: item.variantId,
            shopId: item.shopId ?? null,
            quantity: item.quantity,
            cylinderSaleMode: item.cylinderSale?.mode ?? ("new" as const),
          },
        ],
  );
}
