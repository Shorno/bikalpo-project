"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  SaleLine,
  SaleLineActions,
  SaleTotalsValue,
} from "@/components/checkout/sale-cart";
import { authClient } from "@/lib/auth-client";
import {
  getWarehouseStorefrontCartKey,
  readWarehouseStorefrontCart,
  removeWarehouseStorefrontCartItem,
  replaceWarehouseStorefrontCartLine,
  resolveWarehouseStorefrontBuyerContext,
  updateWarehouseStorefrontCartQuantity,
  type WarehouseStorefrontCartItem,
  warehouseCartLineKey,
  writeWarehouseStorefrontCart,
} from "@/lib/warehouse-storefront-cart";
import { orpc } from "@/utils/orpc";

/**
 * A business buyer's cart in one wholesaler's store, shared by the store page
 * and its checkout page. Kept in the browser per buyer and store.
 */
export function useWarehouseStoreCart(slug: string) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const buyer = session?.user as
    | {
        id: string;
        name?: string | null;
        email?: string | null;
        role?: string | null;
        warehouseSlug?: string | null;
        shopName?: string | null;
        warehouseName?: string | null;
        shopAddress?: string | null;
        warehouseAddress?: string | null;
        phoneNumber?: string | null;
      }
    | undefined;
  // A wholesaler orders from any other wholesaler's store with no approval,
  // as a retailer does (user, 2026-12-15); only its own store is view-only.
  const { orderMode, viewMode } = resolveWarehouseStorefrontBuyerContext(
    buyer?.role ?? undefined,
    buyer?.role === "warehouse" &&
      (buyer.warehouseSlug === slug || buyer.id === slug),
  );
  const isRetailer = orderMode === "retailer";
  const cartKey = orderMode
    ? getWarehouseStorefrontCartKey(orderMode, buyer?.id, slug)
    : null;

  const [cart, setCart] = useState<WarehouseStorefrontCartItem[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    if (sessionPending) return;
    setCart(readWarehouseStorefrontCart(cartKey));
    setIsHydrated(true);
  }, [cartKey, sessionPending]);
  const save = useCallback(
    (next: WarehouseStorefrontCartItem[]) => {
      setCart(next);
      writeWarehouseStorefrontCart(cartKey, next);
    },
    [cartKey],
  );

  // Product IDs, sizes and today's prices for what is in the cart.
  const variantIds = [...new Set(cart.map((item) => item.variantId))].sort(
    (a, b) => a - b,
  );
  const optionsQuery = useQuery({
    ...orpc.warehouse.getStorefrontCartOptions.queryOptions({
      input: { slug, variantIds },
    }),
    enabled: variantIds.length > 0,
    placeholderData: (previous) => previous,
  });
  const products = optionsQuery.data?.products;
  const priced = useMemo(
    () =>
      cart.map((item) => {
        const product = products?.find((entry) =>
          entry.sizes.some((size) => size.variantId === item.variantId),
        );
        const size = product?.sizes.find(
          (entry) => entry.variantId === item.variantId,
        );
        const canExchange = isRetailer && Boolean(size?.canExchange);
        return {
          product,
          size,
          canExchange,
          item: size ? { ...item, price: String(size.price) } : item,
          mode:
            isRetailer && item.cylinderSaleMode === "exchange"
              ? ("exchange" as const)
              : ("new" as const),
        };
      }),
    [cart, isRetailer, products],
  );

  const keyOf = (item: WarehouseStorefrontCartItem) =>
    warehouseCartLineKey(item.variantId, item.cylinderSaleMode);

  const lines: SaleLine[] = priced.map(
    ({ item, product, size, canExchange, mode }) => ({
      key: keyOf(item),
      name: item.productName,
      productCode: size?.productCodes?.[mode] ?? null,
      size: size?.label ?? item.unitLabel,
      variantId: item.variantId,
      sizes: product?.sizes ?? [],
      saleMode: canExchange || mode === "exchange" ? mode : null,
      canExchange,
      quantity: item.quantity,
      unitPrice: Math.max(
        0,
        Number(item.price) -
          (mode === "exchange" ? (size?.exchangeCreditAmount ?? 0) : 0),
      ),
      problem:
        optionsQuery.isSuccess && !optionsQuery.isPlaceholderData && !size
          ? "No longer sold by this store. Remove it to continue."
          : mode === "exchange" && size && !canExchange
            ? "Exchange is no longer offered. Remove it and add it again."
            : null,
    }),
  );

  const actions: SaleLineActions = {
    onQuantity: (line, quantity) => {
      const item = cart.find((entry) => keyOf(entry) === line.key);
      if (!item) return;
      save(
        updateWarehouseStorefrontCartQuantity(
          cart,
          item.variantId,
          quantity - item.quantity,
          item.cylinderSaleMode,
        ),
      );
    },
    onSize: (line, variantId) => {
      const size = products
        ?.flatMap((product) => product.sizes)
        .find((entry) => entry.variantId === variantId);
      if (!size) return;
      const canExchange = isRetailer && size.canExchange;
      save(
        replaceWarehouseStorefrontCartLine(cart, line.key, {
          variantId,
          inventoryId: size.inventoryId,
          unitLabel: size.unitLabel,
          price: String(size.price),
          fulfillmentMode: size.fulfillmentMode,
          supplyMode: size.fulfillmentMode,
          targetVariantId: size.targetVariantId,
          canExchange,
          // A size with no exchange is sold as New.
          ...(canExchange ? {} : { cylinderSaleMode: "new" as const }),
        }),
      );
    },
    onSaleMode: (line, mode) =>
      save(
        replaceWarehouseStorefrontCartLine(cart, line.key, {
          cylinderSaleMode: mode,
        }),
      ),
    onRemove: (line) => {
      const item = cart.find((entry) => keyOf(entry) === line.key);
      if (!item) return;
      save(
        removeWarehouseStorefrontCartItem(
          cart,
          item.variantId,
          item.cylinderSaleMode,
        ),
      );
    },
    onClear: () => save([]),
  };

  return {
    buyer,
    sessionPending,
    orderMode,
    viewMode,
    isRetailer,
    cart,
    save,
    isHydrated,
    /** The cart at today's prices, as the quote and the order send it. */
    pricedCart: priced.map((entry) => ({ ...entry.item, mode: entry.mode })),
    optionsReady:
      variantIds.length === 0 ||
      (!optionsQuery.isPlaceholderData && !optionsQuery.isPending),
    lines,
    actions,
    units: cart.reduce((sum, item) => sum + item.quantity, 0),
  };
}

export type WarehouseStoreCart = ReturnType<typeof useWarehouseStoreCart>;

/** The wholesaler's own totals for the cart. */
export function useWarehouseStoreQuote(
  slug: string,
  store: WarehouseStoreCart,
  selection: {
    delivery: boolean;
    paymentPlan: "pay_now" | "pay_later";
    promotionCode?: string | null;
  },
) {
  const { pricedCart, isRetailer, orderMode, optionsReady } = store;
  const query = useQuery({
    ...orpc.warehouse.getStorefrontCheckoutQuote.queryOptions({
      input: {
        slug,
        lines: pricedCart.map((item) => ({
          key: isRetailer
            ? `${item.variantId}:${item.supplyMode || item.fulfillmentMode || "direct"}:${item.targetVariantId ?? "none"}`
            : `${item.variantId}:direct:none`,
          quantity: item.quantity,
          unitPrice: Number(item.price),
          // The server prices Exchange less its credit, as the order does.
          variantId: item.variantId,
          cylinderSaleMode: item.mode,
        })),
        deliveryMode: selection.delivery ? "courier" : "self_pickup",
        paymentPlan: selection.paymentPlan,
        promotionCode: selection.promotionCode || undefined,
      },
    }),
    enabled: Boolean(orderMode) && pricedCart.length > 0 && optionsReady,
    placeholderData: (previous) => previous,
    retry: false,
    // A quote lasts 10 minutes; keep it fresh while the buyer fills the form.
    refetchInterval: 5 * 60 * 1000,
  });
  const totals = query.data?.quote.totals;
  const subtotal = store.lines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );
  const value: SaleTotalsValue = {
    subtotal: totals?.itemsTotal ?? subtotal,
    discount: totals?.totalDiscount ?? 0,
    offerName: query.data?.appliedOffer?.name,
    vat: totals?.taxAmount ?? 0,
    delivery: (totals?.deliveryFee ?? 0) + (totals?.shippingFee ?? 0),
    total: totals?.grandTotal ?? subtotal,
  };
  return { query, quote: query.data?.quote, totals: value };
}
