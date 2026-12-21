"use client";

import type {
  SaleLine,
  SaleLineActions,
} from "@/components/checkout/sale-cart";
import { useCart } from "@/hooks/use-orpc-cart";

/** The consumer's cart as the shared sale lines. */
export function useConsumerSale() {
  const cart = useCart();
  const lines: SaleLine[] = cart.items.map((item) => ({
    key: String(item.id),
    name: item.productName || item.name,
    productCode: item.productCode,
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
  // The mutations show their own error message.
  const run = (change: Promise<void>) => void change.catch(() => undefined);
  const actions: SaleLineActions = {
    onQuantity: (line, quantity) =>
      run(cart.updateQuantity(Number(line.key), quantity)),
    onSize: (line, variantId) =>
      run(cart.updateSize(Number(line.key), variantId)),
    onSaleMode: (line, mode) =>
      run(cart.updateCylinderSaleMode(Number(line.key), mode)),
    onRemove: (line) => run(cart.removeItem(Number(line.key))),
    onClear: () => run(cart.clearCart()),
    busy: cart.isLoading,
  };
  return { cart, lines, actions };
}
