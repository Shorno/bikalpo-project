import type { CartLinePreview } from "./consumer-cart";

type AddCartItem = (
  productId: number,
  quantity?: number,
  variantId?: number,
  shopId?: string,
  purchaseMode?: "open_order" | "direct",
  cylinderSaleMode?: "new" | "exchange",
  preview?: CartLinePreview,
) => Promise<void>;

interface ReferenceQuickAddInput {
  productId: number;
  variantId: number;
  cylinderSaleMode: "new" | "exchange";
  preview?: CartLinePreview;
}

export async function addReferenceProductToCart(
  addItem: AddCartItem,
  { productId, variantId, cylinderSaleMode, preview }: ReferenceQuickAddInput,
) {
  await addItem(
    productId,
    1,
    variantId,
    undefined,
    "open_order",
    cylinderSaleMode,
    preview,
  );
}
