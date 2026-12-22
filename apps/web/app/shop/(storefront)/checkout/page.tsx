"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  checkoutPayment,
  checkoutProblem,
  STORE_PICKUP_ADDRESS,
  useCheckoutFormValue,
  useDeliveryChoice,
} from "@/components/checkout/checkout-form-state";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { useConsumerSale } from "@/components/checkout/use-consumer-sale";
import { Button } from "@/components/ui/button";
import {
  useCheckoutQuote,
  usePlaceOpenOrder,
  usePlaceOrder,
} from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";

/**
 * The consumer's checkout, laid out as the client's Check out.pdf
 * (2026-12-21). An open order uses the same page without a store name,
 * delivery switch or payment: the retailer's offer settles those.
 */
export default function CustomerCheckoutPage() {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const { cart, lines, actions } = useConsumerSale();
  const isOpenOrder = cart.mode === "open_order";
  const placeOrder = usePlaceOrder();
  const placeOpenOrder = usePlaceOpenOrder();
  const submitting = placeOrder.isPending || placeOpenOrder.isPending;
  const [delivery, setDelivery] = useDeliveryChoice();
  const [promotionInput, setPromotionInput] = useState("");
  const [promotionCode, setPromotionCode] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);

  const account = session?.user as
    | { name?: string | null; email?: string | null; phoneNumber?: string }
    | undefined;
  const prefill = useMemo(
    () =>
      account
        ? { name: account.name ?? "", phone: account.phoneNumber ?? "" }
        : null,
    [account],
  );
  const { form, update } = useCheckoutFormValue(prefill);
  const payment = checkoutPayment(form);
  // Quote and order must price the same area.
  const area = (isOpenOrder || delivery) && form.area ? form.area : undefined;

  const quoteQuery = useCheckoutQuote(
    {
      area,
      deliveryMode: delivery ? "courier" : "self_pickup",
      paymentPlan: payment.paymentPlan,
      promotionCode: promotionCode ?? undefined,
    },
    cart.mode === "direct" && lines.length > 0,
  );
  const quote = quoteQuery.data?.quote;
  const modes = quoteQuery.data?.availableDeliveryModes;
  const offer = quoteQuery.data?.appliedOffer;

  // A store that only delivers, or only hands over, settles the switch.
  useEffect(() => {
    if (!modes) return;
    if (delivery && !modes.courier) setDelivery(false);
    if (!delivery && !modes.selfPickup) setDelivery(true);
  }, [delivery, modes, setDelivery]);

  const shippingInfo = () => {
    const delivered = isOpenOrder || delivery;
    return {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: account?.email || undefined,
      address: delivered ? form.address.trim() : STORE_PICKUP_ADDRESS,
      city: delivered ? form.city : "",
      area,
      postalCode: delivered ? form.postalCode || undefined : undefined,
      customerNote: form.note.trim() || undefined,
      lat: delivered ? form.lat || undefined : undefined,
      lng: delivered ? form.lng || undefined : undefined,
    };
  };

  const submit = async () => {
    if (!session?.user) {
      toast.error("Please login to place an order");
      router.push("/login");
      return;
    }
    const problem =
      checkoutProblem(form, {
        delivery: isOpenOrder || delivery,
        needsPin: isOpenOrder,
      }) ?? lines.find((line) => line.problem)?.problem;
    if (problem) {
      toast.error(problem);
      return;
    }
    try {
      if (isOpenOrder) {
        const result = await placeOpenOrder.mutateAsync({
          shippingInfo: { ...shippingInfo(), lat: form.lat, lng: form.lng },
        });
        if (result.order?.id) {
          toast.success("Finding the best shops for you!");
          actions.onClear();
          router.push(`/open-orders/${result.order.id}`);
        }
        return;
      }
      if (!quote) return;
      idempotencyKey.current ??= crypto.randomUUID();
      const result = await placeOrder.mutateAsync({
        shippingInfo: shippingInfo(),
        paymentMethod: payment.paymentMethod,
        checkout: {
          deliveryMode: delivery ? "courier" : "self_pickup",
          paymentPlan: payment.paymentPlan,
          paymentReference: payment.paymentReference,
          promotionCode: promotionCode ?? undefined,
          quoteVersion: quote.version,
          quoteExpiresAt: new Date(quote.expiresAt),
          idempotencyKey: idempotencyKey.current,
          invoiceContact: {
            name: form.name.trim(),
            phone: form.phone.trim(),
            email: account?.email || undefined,
          },
        },
      });
      // The next order needs its own key, or it would return this one.
      idempotencyKey.current = null;
      if (result.order?.orderNumber) {
        toast.success("Order placed successfully!");
        actions.onClear();
        router.push(`/order-confirmation/${result.order.orderNumber}`);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.";
      // A refused quote: fetch the current one so the summary shows the
      // real total and the next Place order goes through.
      if (/checkout (totals changed|quote expired)/i.test(message)) {
        void quoteQuery.refetch();
      }
      toast.error(message);
    }
  };

  if (!cart.isHydrated) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" aria-hidden="true" />
        Preparing your checkout…
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="flex min-h-[65vh] flex-col items-center justify-center px-4 text-center">
        <h1 className="text-lg font-semibold">Your cart is empty</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add some products to your cart before checking out.
        </p>
        <Button asChild className="mt-5 h-10">
          <Link href="/products">Browse products</Link>
        </Button>
      </div>
    );
  }

  const shop = cart.items.find((item) => item.shopName);
  const shopLabel = shop?.shopName
    ? `-${shop.shopName}${shop.shopCode ? `(${shop.shopCode})` : ""}`
    : "";

  return (
    <CheckoutView
      title={isOpenOrder ? "Open order" : `Direct order${shopLabel}`}
      intro={
        isOpenOrder
          ? "Nearby retailers who have every item send you one full offer. You compare the offers and choose. Nothing is paid now."
          : undefined
      }
      backHref={
        !isOpenOrder && shop?.shopSlug
          ? `/stores/${shop.shopSlug}`
          : "/products"
      }
      form={form}
      onForm={update}
      lines={lines}
      actions={actions}
      totals={{
        subtotal: quote?.totals.itemsTotal ?? cart.totalPrice,
        discount:
          (quote?.totals.totalDiscount ?? 0) + (offer?.discountAmount ?? 0),
        offerName: offer?.name,
        vat: quote?.totals.taxAmount ?? 0,
        delivery:
          (quote?.totals.deliveryFee ?? 0) + (quote?.totals.shippingFee ?? 0),
        total: quoteQuery.data?.totalAfterOffer ?? cart.totalPrice,
      }}
      delivery={
        isOpenOrder
          ? undefined
          : {
              on: delivery,
              onChange: setDelivery,
              canSwitch: !modes || (modes.selfPickup && modes.courier),
            }
      }
      promotion={
        isOpenOrder
          ? undefined
          : {
              input: promotionInput,
              applied: quote?.promotionCode ?? null,
              error: promotionCode ? (quoteQuery.error?.message ?? null) : null,
              applying: Boolean(promotionCode) && quoteQuery.isFetching,
              onInput: setPromotionInput,
              onApply: () => setPromotionCode(promotionInput.trim()),
              onClear: () => {
                setPromotionCode(null);
                setPromotionInput("");
              },
            }
      }
      payee={isOpenOrder ? undefined : "retailer"}
      updating={!isOpenOrder && quoteQuery.isFetching}
      quoteError={
        cart.mode == null
          ? "This cart mixes open order and retailer products. Clear it and add them again."
          : promotionCode
            ? null
            : (quoteQuery.error?.message ?? null)
      }
      submitting={submitting}
      submitLabel={isOpenOrder ? "Request offers" : "Place order"}
      canSubmit={isOpenOrder || Boolean(quote)}
      onSubmit={() => void submit()}
    />
  );
}
