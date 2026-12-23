"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCart } from "@/hooks/use-orpc-cart";
import { type PastOrderItem, reorderLines } from "@/lib/consumer-cart";

/** Puts a past order's products in the cart and opens checkout. */
export function ReorderButton({
  shopId,
  items,
  className,
}: {
  /** The retailer who delivered the order. */
  shopId: string | null;
  items: readonly PastOrderItem[];
  className?: string;
}) {
  const router = useRouter();
  const { addItems } = useCart();
  const [isAdding, setIsAdding] = useState(false);

  const reorder = async () => {
    const lines = reorderLines(shopId, items);
    if (lines.length === 0) {
      toast.error("These products can no longer be ordered.");
      return;
    }
    setIsAdding(true);
    const added = await addItems(lines);
    setIsAdding(false);
    if (!added) return;
    const missing = items.length - lines.length;
    if (missing > 0) {
      toast.info(
        missing === 1
          ? "1 product can no longer be ordered and was left out."
          : `${missing} products can no longer be ordered and were left out.`,
      );
    }
    router.push("/checkout");
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={className}
      disabled={isAdding}
      onClick={reorder}
    >
      Reorder
    </Button>
  );
}
