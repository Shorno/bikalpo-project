"use client";

import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { CheckoutSeller } from "@/components/checkout/seller-id-box";
import type { useCart } from "@/hooks/use-orpc-cart";
import { cartSyncLines, moveCartLines } from "@/lib/consumer-cart";
import { orpc } from "@/utils/orpc";

const SELLER_KEY = "checkout-seller";

/** The shop picked by ID, kept so a reload can still take it off. */
function keepSeller(shopId: string | null) {
  try {
    if (shopId) window.sessionStorage.setItem(SELLER_KEY, shopId);
    else window.sessionStorage.removeItem(SELLER_KEY);
  } catch {
    // Without storage the choice lasts until the page is reloaded.
  }
}

function keptSeller() {
  try {
    return window.sessionStorage.getItem(SELLER_KEY);
  } catch {
    return null;
  }
}

/**
 * The seller picked by ID on the checkout page. While the seller misses a
 * product the cart stays an open order, with that product marked; once the
 * seller has everything the cart becomes a direct order from that seller.
 */
export function useCheckoutSeller(cart: ReturnType<typeof useCart>) {
  const [sellerId, setSellerId] = useState<string | null>(null);
  const lines = cartSyncLines(cart.items).map(({ shopId: _, ...line }) => line);
  const query = useQuery(
    orpc.customer.checkSeller.queryOptions({
      input:
        sellerId && lines.length > 0 ? { seller: sellerId, lines } : skipToken,
      // The last answer stays while a changed quantity is checked.
      placeholderData: keepPreviousData,
      staleTime: 15_000,
      retry: false,
      meta: { ownError: true },
    }),
  );
  const answer = sellerId ? query.data : undefined;
  // An answer for the cart as it was before the last change.
  const isCurrent = Boolean(answer) && !query.isPlaceholderData;
  const answerFor = (variantId: number | null, saleMode: string | null) =>
    answer?.lines.find(
      (line) =>
        (line.variantId === variantId ||
          line.sellerProduct?.variantId === variantId) &&
        line.cylinderSaleMode === (saleMode ?? "new"),
    );

  const { mode, moveItems } = cart;
  const cartShopId = mode === "direct" ? cart.items[0]?.shopId : null;
  useEffect(() => {
    if (cartShopId && cartShopId === keptSeller()) {
      setSellerId((current) => current ?? cartShopId);
    }
  }, [cartShopId]);
  useEffect(() => {
    if (!answer || !isCurrent || mode !== "open_order") return;
    if (answer.lines.some((line) => !line.sellerProduct)) return;
    keepSeller(answer.seller.id);
    void moveItems((items) =>
      moveCartLines(items, answer.seller.id, (item) => {
        const found = answer.lines.find(
          (line) => line.variantId === item.variantId,
        );
        return found?.sellerProduct ?? null;
      }),
    );
  }, [answer, isCurrent, mode, moveItems]);

  const remove = () => {
    setSellerId(null);
    keepSeller(null);
    if (!answer || mode !== "direct") return;
    const openProduct = (variantId: number | null | undefined) =>
      answerFor(variantId ?? null, "new")?.openProduct ??
      answerFor(variantId ?? null, "exchange")?.openProduct ??
      null;
    const kept = cart.items.filter((item) => openProduct(item.variantId));
    if (kept.length < cart.items.length) {
      toast.info("Products only this seller has were taken out of the cart.");
    }
    void moveItems((items) =>
      moveCartLines(items, null, (item) => openProduct(item.variantId)),
    );
  };

  const box: CheckoutSeller = {
    chosen: answer
      ? { name: answer.seller.name, code: answer.seller.code }
      : null,
    checking: query.isFetching,
    error: sellerId ? (query.error?.message ?? null) : null,
    onChoose: (next) => {
      if (next === sellerId) void query.refetch();
      else setSellerId(next);
    },
    onRemove: remove,
  };

  return {
    box,
    /** A direct cart from a store's page already has its seller. */
    isPicked: sellerId !== null,
    /** The order is placed: the next cart starts without a seller. */
    forget: () => keepSeller(null),
    checking: sellerId !== null && !query.isError && !isCurrent,
    /** Why this seller can't deliver a line, or null when it can. */
    problemFor: (variantId: number | null, saleMode: string | null) => {
      const line = answerFor(variantId, saleMode);
      if (!line || line.sellerProduct) return null;
      return line.availableQty
        ? `This seller has only ${line.availableQty} in stock`
        : "This seller does not have this product in stock";
    },
  };
}
