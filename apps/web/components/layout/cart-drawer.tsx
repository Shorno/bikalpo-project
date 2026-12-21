"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useDeliveryChoice } from "@/components/checkout/checkout-form-state";
import {
  formatTaka,
  SaleHeader,
  SaleLines,
  SaleTotals,
} from "@/components/checkout/sale-cart";
import { useConsumerSale } from "@/components/checkout/use-consumer-sale";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useCheckoutQuote } from "@/hooks/use-customer-api";
import { cn } from "@/lib/utils";

interface CartDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  variant?: "default" | "emerald";
}

export function CartDrawer({
  open,
  onOpenChange,
  variant = "default",
}: CartDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex flex-col gap-0 p-0 data-[side=right]:w-full sm:max-w-md"
      >
        <CartDrawerBody
          onClose={() => onOpenChange(false)}
          isEmerald={variant === "emerald"}
        />
      </SheetContent>
    </Sheet>
  );
}

/** Mounted only while the drawer is open, so it prices only an open cart. */
function CartDrawerBody({
  onClose,
  isEmerald,
}: {
  onClose: () => void;
  isEmerald: boolean;
}) {
  const { cart, lines, actions } = useConsumerSale();
  const [delivery, setDelivery] = useDeliveryChoice();
  const isDirect = cart.mode === "direct";
  const quoteQuery = useCheckoutQuote(
    {
      deliveryMode: delivery ? "courier" : "self_pickup",
      paymentPlan: "pay_later",
    },
    isDirect && lines.length > 0,
  );
  const quote = quoteQuery.data?.quote;
  const modes = quoteQuery.data?.availableDeliveryModes;
  const offer = quoteQuery.data?.appliedOffer;

  return (
    <>
      <SheetHeader className="border-b px-4 py-3 pr-12">
        <SheetTitle>Cart</SheetTitle>
        <SheetDescription className="sr-only">
          Review the products in your cart and continue to checkout.
        </SheetDescription>
      </SheetHeader>

      {!cart.isHydrated ? (
        <div className="flex min-h-48 flex-1 items-center justify-center">
          <Loader2
            className="size-5 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
          <span className="sr-only">Loading cart</span>
        </div>
      ) : lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
          <h3 className="text-base font-semibold">Your cart is empty</h3>
          <p className="mt-1 max-w-64 text-sm text-muted-foreground">
            Add products to your cart to review quantities and continue to
            checkout.
          </p>
          <SheetClose asChild>
            <Button variant="outline" className="mt-5 h-10" asChild>
              <Link href="/products">Continue shopping</Link>
            </Button>
          </SheetClose>
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 divide-y overflow-y-auto">
            <div className="px-4 py-3">
              <SaleHeader
                lines={lines}
                onClear={actions.onClear}
                busy={actions.busy}
              />
            </div>
            <SaleLines lines={lines} actions={actions} />
          </div>
          <footer className="border-t pb-[env(safe-area-inset-bottom)]">
            {isDirect ? (
              <SaleTotals
                totals={{
                  subtotal: quote?.totals.itemsTotal ?? cart.totalPrice,
                  discount:
                    (quote?.totals.totalDiscount ?? 0) +
                    (offer?.discountAmount ?? 0),
                  offerName: offer?.name,
                  vat: quote?.totals.taxAmount ?? 0,
                  delivery:
                    (quote?.totals.deliveryFee ?? 0) +
                    (quote?.totals.shippingFee ?? 0),
                  total: quoteQuery.data?.totalAfterOffer ?? cart.totalPrice,
                }}
                delivery={{
                  on: delivery,
                  onChange: setDelivery,
                  canSwitch: !modes || (modes.selfPickup && modes.courier),
                }}
                updating={quoteQuery.isFetching}
              />
            ) : (
              <div className="flex items-center justify-between bg-muted/40 px-4 py-3 text-sm font-semibold">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatTaka(cart.totalPrice)}
                </span>
              </div>
            )}
            {quoteQuery.error ? (
              <p className="px-4 pt-3 text-sm text-destructive" role="alert">
                {quoteQuery.error.message}
              </p>
            ) : null}
            <div className="p-4">
              <Button
                className={cn(
                  "h-11 w-full",
                  isEmerald && "bg-emerald-600 hover:bg-emerald-700",
                )}
                asChild
              >
                <Link href="/checkout" onClick={onClose}>
                  <ArrowRight className="size-4" aria-hidden="true" />
                  Check Out
                </Link>
              </Button>
            </div>
          </footer>
        </>
      )}
    </>
  );
}
