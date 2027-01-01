"use client";

import { Heart, Loader2 } from "lucide-react";
import { useLoginRequired } from "@/components/features/auth/login-required-modal";
import { Button } from "@/components/ui/button";
import {
  useRemoveSavedItem,
  useSavedItemKeys,
  useSaveItem,
} from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

type SaveItemButtonProps = {
  productId: number;
  variantId?: number;
  shopId?: string;
  quantity: number;
  cylinderSaleMode?: "new" | "exchange";
};

function isSameSavedItem(
  item: {
    productId: number;
    variantId: number | null;
    shopId: string | null;
    cylinderSaleMode: "new" | "exchange";
  },
  target: SaveItemButtonProps,
) {
  return (
    item.productId === target.productId &&
    (item.variantId ?? undefined) === target.variantId &&
    (item.shopId ?? undefined) === target.shopId &&
    item.cylinderSaleMode === (target.cylinderSaleMode ?? "new")
  );
}

/** Save or unsave the size the product page currently shows. */
export function SaveItemButton({
  productId,
  variantId,
  shopId,
  quantity,
  cylinderSaleMode,
}: SaveItemButtonProps) {
  const { data: session } = authClient.useSession();
  const { showLoginModal } = useLoginRequired();
  const isConsumer = session?.user.role === "consumer";
  const keys = useSavedItemKeys(isConsumer);
  const saveItem = useSaveItem();
  const removeItem = useRemoveSavedItem();
  const saved = Boolean(
    keys.data?.items.some((item) =>
      isSameSavedItem(item, {
        productId,
        variantId,
        shopId,
        quantity,
        cylinderSaleMode,
      }),
    ),
  );
  const pending = saveItem.isPending || removeItem.isPending;

  const handleClick = async () => {
    if (!session) {
      showLoginModal();
      return;
    }
    if (!isConsumer) return;
    if (saved) {
      await removeItem.mutateAsync({
        productId,
        variantId,
        shopId,
        cylinderSaleMode: cylinderSaleMode ?? "new",
      });
      return;
    }
    await saveItem.mutateAsync({
      productId,
      variantId,
      shopId,
      quantity,
      cylinderSaleMode: cylinderSaleMode ?? "new",
    });
  };

  if (session && !isConsumer) return null;

  return (
    <Button
      type="button"
      variant="outline"
      className="h-12 px-4"
      onClick={() => {
        void handleClick();
      }}
      disabled={pending || variantId == null}
      aria-pressed={saved}
      aria-label={saved ? "Remove from saved items" : "Save item"}
    >
      {pending ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : (
        <Heart
          className={cn("h-5 w-5", saved && "fill-current text-rose-600")}
        />
      )}
      <span className="hidden sm:inline">{saved ? "Saved" : "Save"}</span>
    </Button>
  );
}
