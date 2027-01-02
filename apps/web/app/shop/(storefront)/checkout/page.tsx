"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  type CheckoutFormValue,
  checkoutPayment,
  checkoutProblem,
  STORE_PICKUP_ADDRESS,
  useCheckoutFormValue,
  useDeliveryChoice,
} from "@/components/checkout/checkout-form-state";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { useCheckoutSeller } from "@/components/checkout/use-checkout-seller";
import {
  consumerSaleTotals,
  useConsumerSale,
} from "@/components/checkout/use-consumer-sale";
import { Button } from "@/components/ui/button";
import {
  useCheckoutQuote,
  useMyAddresses,
  usePlaceOpenOrder,
  usePlaceOrder,
  useProfile,
} from "@/hooks/use-customer-api";
import { authClient } from "@/lib/auth-client";
import { fullAddressText } from "@/lib/profile-address";

type SavedAddress = NonNullable<
  ReturnType<typeof useMyAddresses>["data"]
>["addresses"][number];

/** What a saved address fills in; an empty place clears the last one. */
function addressFields(saved: SavedAddress): Partial<CheckoutFormValue> {
  return {
    name: saved.recipientName,
    phone: saved.phone,
    address: fullAddressText(saved),
    city: saved.city,
    area: saved.area ?? "",
    postalCode: saved.postalCode ?? "",
    lat: saved.lat ?? "",
    lng: saved.lng ?? "",
  };
}

/**
 * The consumer's checkout, laid out as the client's Check out.pdf
 * (2026-12-21). An open order uses the same page without a store name,
 * delivery switch or payment: the retailer's offer settles those.
 */
export default function CustomerCheckoutPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const { cart, lines: cartLines, actions } = useConsumerSale();
  const seller = useCheckoutSeller(cart);
  const lines = cartLines.map((line) => {
    const missing = seller.problemFor(line.variantId, line.saleMode);
    return missing ? { ...line, problem: missing, unavailable: true } : line;
  });
  const isOpenOrder = cart.mode === "open_order";
  const placeOrder = usePlaceOrder();
  const placeOpenOrder = usePlaceOpenOrder();
  const submitting = placeOrder.isPending || placeOpenOrder.isPending;
  const [delivery, setDelivery] = useDeliveryChoice();
  const [promotionInput, setPromotionInput] = useState("");
  const [promotionCode, setPromotionCode] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  // The order page opens next; the emptied cart must not show before it.
  const [isPlaced, setIsPlaced] = useState(false);

  const account = session?.user as
    | { name?: string | null; email?: string | null; phoneNumber?: string }
    | undefined;
  const profileQuery = useProfile(Boolean(account));
  const addressesQuery = useMyAddresses(Boolean(account));
  const profile = profileQuery.data?.profile;
  const addresses = addressesQuery.data?.addresses ?? [];
  // The default comes first; without one, the newest.
  const firstAddress = addresses[0];
  const accountLoaded =
    !profileQuery.isPending && !addressesQuery.isPending && Boolean(account);
  const prefill = useMemo(
    () =>
      accountLoaded
        ? {
            name: profile?.ownerName ?? account?.name ?? "",
            phone: profile?.phoneNumber ?? account?.phoneNumber ?? "",
            ...(firstAddress ? addressFields(firstAddress) : {}),
          }
        : null,
    [accountLoaded, account, profile, firstAddress],
  );
  const { form, update, filled } = useCheckoutFormValue(prefill);
  const [pickedAddressId, setPickedAddressId] = useState<string | null>(null);
  // The address the form was filled from, even if the default changes later.
  const filledFromId = useRef<string | null>(null);
  if (!filled && firstAddress) filledFromId.current = String(firstAddress.id);
  const selectedAddressId = pickedAddressId ?? filledFromId.current;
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
    cart.mode === "direct" && lines.length > 0 && cart.isSaved,
  );
  const quote = quoteQuery.data?.quote;
  const modes = quoteQuery.data?.availableDeliveryModes;
  const { totals, updating } = consumerSaleTotals(cart, quoteQuery);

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
        await cart.saveNow();
        const result = await placeOpenOrder.mutateAsync({
          shippingInfo: { ...shippingInfo(), lat: form.lat, lng: form.lng },
        });
        if (result.order?.id) {
          setIsPlaced(true);
          cart.emptyAfterOrder();
          router.push(`/account/open-orders/${result.order.id}`);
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
        setIsPlaced(true);
        seller.forget();
        cart.emptyAfterOrder();
        router.push(`/account/orders/${result.order.orderNumber}`);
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

  // The map starts from the saved address, so that has to be there first.
  if (
    isPlaced ||
    !cart.isHydrated ||
    sessionPending ||
    (account && !filled)
  ) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" aria-hidden="true" />
        {isPlaced ? "Opening your order…" : "Preparing your checkout…"}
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
  const { chosen } = seller.box;
  const shopName = chosen?.name ?? shop?.shopName;
  const shopCode = chosen ? chosen.code : shop?.shopCode;
  const shopLabel = shopName
    ? `-${shopName}${shopCode ? `(${shopCode})` : ""}`
    : "";

  return (
    <CheckoutView
      title={isOpenOrder && !chosen ? "Open order" : `Direct order${shopLabel}`}
      intro={
        isOpenOrder && !chosen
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
      totals={totals}
      delivery={
        isOpenOrder
          ? undefined
          : {
              on: delivery,
              onChange: setDelivery,
              canSwitch: !modes || (modes.selfPickup && modes.courier),
            }
      }
      savedAddresses={{
        options: addresses.map((saved) => ({
          id: String(saved.id),
          label: `${saved.label}: ${fullAddressText(saved)}`,
        })),
        selectedId: selectedAddressId,
        onSelect: (id) => {
          const saved = addresses.find((row) => String(row.id) === id);
          if (!saved) return;
          setPickedAddressId(id);
          update(addressFields(saved));
        },
      }}
      seller={isOpenOrder || seller.isPicked ? seller.box : undefined}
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
      updating={!isOpenOrder && updating}
      quoteError={
        cart.mode == null
          ? "This cart mixes open order and retailer products. Clear it and add them again."
          : promotionCode
            ? null
            : (quoteQuery.error?.message ?? null)
      }
      submitting={submitting}
      submitLabel={
        isOpenOrder && !chosen ? "Request offers" : "Place order"
      }
      canSubmit={
        !seller.checking &&
        !lines.some((line) => line.unavailable) &&
        // A chosen seller makes it a direct order first.
        (isOpenOrder ? !chosen : Boolean(quote) && !updating)
      }
      onSubmit={() => void submit()}
    />
  );
}
