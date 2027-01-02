"use client";

import { useIsMobile } from "@/hooks/use-mobile";
import { useCart } from "@/hooks/use-orpc-cart";
import { BuyerNotificationBell } from "./buyer-notification-bell";
import { CartButton } from "./cart-button";

/** `data-hide` marks the small cross on the bell, which has its own size. */
const BUTTON =
  "[&_button:not([data-hide])]:size-12 [&_button]:rounded-full [&_button]:border [&_button]:bg-background [&_button:not([data-hide])]:text-primary [&_button]:shadow-lg";

/**
 * Float above the page (client 2027-01-02): the bell on any screen while
 * there is a new notification and the buyer has not hidden it, the cart on a
 * phone once it holds a product.
 */
export function BuyerFloatingButtons({ cart }: { cart: boolean }) {
  const isMobile = useIsMobile();
  const { totalItems, isHydrated } = useCart();

  return (
    <div
      className={`fixed right-4 bottom-[calc(var(--phone-bar,0px)+env(safe-area-inset-bottom)+1rem)] z-40 flex flex-col gap-3 print:hidden ${BUTTON}`}
    >
      <BuyerNotificationBell onlyNew />
      {cart && isMobile && isHydrated && totalItems > 0 ? (
        <CartButton iconOnly />
      ) : null}
    </div>
  );
}
