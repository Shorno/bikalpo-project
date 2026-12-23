"use client";

import {
  type StorefrontAddSelection,
  type StorefrontProduct,
  StorefrontProductCard,
} from "@/components/storefront/retailer-storefront";
import { useCart } from "@/hooks/use-orpc-cart";
import { addRetailerProductToCart } from "@/lib/retailer-quick-add";

interface StoreRelatedProductsGridProps {
  products: StorefrontProduct[];
  storeSlug: string;
  shopId: string;
  previewMode: boolean;
}

export function StoreRelatedProductsGrid({
  products,
  storeSlug,
  shopId,
  previewMode,
}: StoreRelatedProductsGridProps) {
  const { addItem, items: cartItems, updateQuantity } = useCart();

  const handleQuickAdd = async (
    product: StorefrontProduct,
    selection: StorefrontAddSelection,
  ) => {
    if (previewMode) return;

    await addRetailerProductToCart(addItem, {
      productId: product.id,
      variantId: selection.variantId,
      shopId,
      cylinderSaleMode: selection.cylinderSaleMode,
      preview: selection.preview,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {products.map((product) => (
        <StorefrontProductCard
          key={product.id}
          product={product}
          shopSlug={storeSlug}
          shopId={shopId}
          previewMode={previewMode}
          cartItems={cartItems}
          onQuickAdd={handleQuickAdd}
          onUpdateQuantity={updateQuantity}
        />
      ))}
    </div>
  );
}
