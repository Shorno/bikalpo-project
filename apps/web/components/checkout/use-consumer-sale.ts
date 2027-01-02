"use client";

import type {
  SaleLine,
  SaleLineActions,
  SaleTotalsValue,
} from "@/components/checkout/sale-cart";
import type { useCheckoutQuote } from "@/hooks/use-customer-api";
import { useCart } from "@/hooks/use-orpc-cart";

/** The consumer's cart as the shared sale lines. */
export function useConsumerSale() {
  const cart = useCart();
  const lines: SaleLine[] = cart.items.map((item) => ({
    key: String(item.id),
    name: item.productName || item.name,
    productCode: item.productCodes?.[item.cylinderSale?.mode ?? "new"] ?? null,
    size: item.sizeLabel || item.size,
    variantId: item.variantId ?? null,
    sizes: item.sizeOptions ?? [],
    saleMode: item.cylinderSale?.mode ?? null,
    canExchange: item.cylinderSale?.exchangeEnabled ?? false,
    quantity: item.quantity,
    unitPrice: item.price,
    problem:
      item.cylinderSale?.selectionValid === false
        ? "Choose New or Exchange again"
        : null,
  }));
  const actions: SaleLineActions = {
    onQuantity: (line, quantity) =>
      void cart.updateQuantity(Number(line.key), quantity),
    onSize: (line, variantId) =>
      void cart.updateSize(Number(line.key), variantId),
    onSaleMode: (line, mode) =>
      void cart.updateCylinderSaleMode(Number(line.key), mode),
    onRemove: (line) => void cart.removeItem(Number(line.key)),
    onClear: () => void cart.clearCart(),
  };
  return { cart, lines, actions };
}

/**
 * The totals under the cart. The server's quote decides them; until it has
 * priced the last change, they follow the cart with the quote's own discount,
 * VAT and delivery.
 */
export function consumerSaleTotals(
  cart: Pick<ReturnType<typeof useCart>, "isSaved" | "mode" | "totalPrice">,
  quoteQuery: Pick<ReturnType<typeof useCheckoutQuote>, "data" | "isFetching">,
): { totals: SaleTotalsValue; updating: boolean } {
  // An open order has no quote; one kept from a direct order is not for it.
  const data = cart.mode === "direct" ? quoteQuery.data : undefined;
  const parts = data?.quote.totals;
  const updating = !cart.isSaved || quoteQuery.isFetching;
  const subtotal = updating || !parts ? cart.totalPrice : parts.itemsTotal;
  const discount =
    (parts?.totalDiscount ?? 0) + (data?.appliedOffer?.discountAmount ?? 0);
  const vat = parts?.taxAmount ?? 0;
  const delivery = (parts?.deliveryFee ?? 0) + (parts?.shippingFee ?? 0);
  return {
    totals: {
      subtotal,
      discount,
      offerName: data?.appliedOffer?.name,
      vat,
      delivery,
      total:
        updating || !data
          ? Math.max(0, subtotal - discount + vat + delivery)
          : data.totalAfterOffer,
    },
    updating,
  };
}
