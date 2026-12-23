"use client";

import { Loader2, Minus, Plus, ShoppingCart } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/use-orpc-cart";
import type { CartLinePreview } from "@/lib/consumer-cart";

interface ProductActionsProps {
  product: {
    id: number;
    name: string;
    price: number;
    image: string;
    size: string;
  };
  variantId?: number;
  orderMin?: number;
  orderMax?: number;
  orderIncrement?: number;
  variant?: "default" | "emerald";
  shopId?: string;
  purchaseMode?: "open_order" | "direct";
  cylinderSaleMode?: "new" | "exchange";
  /** The cart line as this page shows the product. */
  preview?: CartLinePreview;
  onQuantityChange?: (quantity: number) => void;
  actionLabel?: string;
  secondaryAction?: ReactNode;
}

export function ProductActions({
  product,
  variantId,
  orderMin = 1,
  orderMax,
  orderIncrement = 1,
  variant = "default",
  shopId,
  purchaseMode = shopId ? "direct" : "open_order",
  cylinderSaleMode,
  preview,
  onQuantityChange,
  actionLabel,
  secondaryAction,
}: ProductActionsProps) {
  const effectiveMin = Math.max(1, orderMin);
  // The seller's own limit; its stock never limits an order (user 2026-12-23).
  const effectiveMax = orderMax ?? Number.POSITIVE_INFINITY;
  const step = Math.max(1, orderIncrement);

  const [quantity, setQuantity] = useState(effectiveMin);
  const [isAdding, setIsAdding] = useState(false);
  const { addItem } = useCart();

  const handleIncrement = () => {
    const next = quantity + step;
    if (next <= effectiveMax) {
      setQuantity(next);
      onQuantityChange?.(next);
    }
  };

  const handleDecrement = () => {
    const next = quantity - step;
    if (next >= effectiveMin) {
      setQuantity(next);
      onQuantityChange?.(next);
    }
  };

  const handleAddToCart = async () => {
    setIsAdding(true);
    try {
      await addItem(
        product.id,
        quantity,
        variantId,
        shopId,
        purchaseMode,
        cylinderSaleMode,
        preview ?? {
          name: product.name,
          image: product.image,
          size: product.size,
          price: product.price,
          exchange: null,
        },
      );
    } finally {
      setIsAdding(false);
    }
  };

  const isEmerald = variant === "emerald";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="text-gray-600 font-medium">Quantity:</span>
        <div className="flex items-center border rounded-lg">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-r-none"
            onClick={handleDecrement}
            disabled={quantity <= effectiveMin || isAdding}
            aria-label="Decrease quantity"
          >
            <Minus className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center font-medium">{quantity}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-l-none"
            onClick={handleIncrement}
            disabled={quantity >= effectiveMax || isAdding}
            aria-label="Increase quantity"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        <Button
          className={`flex-1 h-12 text-base ${isEmerald ? "bg-emerald-600 hover:bg-emerald-700" : ""}`}
          onClick={handleAddToCart}
          disabled={isAdding || (purchaseMode === "direct" && !shopId)}
        >
          {isAdding ? (
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          ) : (
            <ShoppingCart className="mr-2 h-5 w-5" />
          )}
          {purchaseMode === "direct" && !shopId
            ? "Choose a retailer"
            : isAdding
              ? "Adding..."
              : (actionLabel ??
                (purchaseMode === "open_order"
                  ? "Add to open order"
                  : "Add to cart"))}
        </Button>
        {secondaryAction}
      </div>

      {isEmerald && (
        <div className="bg-gray-50 rounded-lg p-4">
          <div className="flex justify-between items-center">
            <span className="text-gray-600">
              {purchaseMode === "open_order"
                ? "Reference subtotal:"
                : "Total price:"}
            </span>
            <span className="text-2xl font-bold text-gray-900">
              ৳{(product.price * quantity).toLocaleString("en-BD")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
