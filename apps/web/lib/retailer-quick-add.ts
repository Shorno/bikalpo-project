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

interface RetailerQuickAddInput {
  productId: number;
  variantId: number;
  shopId: string;
  cylinderSaleMode?: "new" | "exchange";
  preview?: CartLinePreview;
}

export async function addRetailerProductToCart(
  addItem: AddCartItem,
  {
    productId,
    variantId,
    shopId,
    cylinderSaleMode,
    preview,
  }: RetailerQuickAddInput,
) {
  await addItem(
    productId,
    1,
    variantId,
    shopId,
    "direct",
    cylinderSaleMode,
    preview,
  );
}
