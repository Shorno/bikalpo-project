"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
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
import { Button } from "@/components/ui/button";
import {
  useWarehouseStoreCart,
  useWarehouseStoreQuote,
} from "@/hooks/use-warehouse-store-cart";
import { getPortalUrl } from "@/lib/portal-urls";
import { orpc } from "@/utils/orpc";

/**
 * Check Out from a wholesaler's store: the same page a consumer gets
 * (client 2026-12-21, items 17 and 18).
 */
export default function WarehouseStoreCheckoutPage() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  const storeHref = `/w/${encodeURIComponent(slug)}`;
  const store = useWarehouseStoreCart(slug);
  const { buyer, isRetailer, lines, actions } = store;
  const [delivery, setDelivery] = useDeliveryChoice();
  const [promotionInput, setPromotionInput] = useState("");
  const [promotionCode, setPromotionCode] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const idempotencyKey = useRef<string | null>(null);

  const { data: warehouse, isPending: warehousePending } = useQuery(
    orpc.warehouse.getStorefrontBySlug.queryOptions({ input: { slug } }),
  );
  const prefill = useMemo(
    () =>
      buyer
        ? {
            name: buyer.shopName || buyer.warehouseName || buyer.name || "",
            phone: buyer.phoneNumber || "",
            address: buyer.shopAddress || buyer.warehouseAddress || "",
          }
        : null,
    [buyer],
  );
  const { form, update } = useCheckoutFormValue(prefill);
  const payment = checkoutPayment(form);
  const {
    query: quoteQuery,
    quote,
    totals,
  } = useWarehouseStoreQuote(slug, store, {
    delivery,
    paymentPlan: payment.paymentPlan,
    promotionCode,
  });

  const settings = warehouse?.checkoutConfiguration;
  // A store that only delivers, or only hands over, settles the switch.
  useEffect(() => {
    if (!settings) return;
    if (delivery && !settings.allowCourier) setDelivery(false);
    if (!delivery && !settings.allowSelfPickup) setDelivery(true);
  }, [delivery, setDelivery, settings]);

  const orderMutation = useMutation({
    mutationFn: async () => {
      if (!quote) throw new Error("The totals are still being calculated");
      idempotencyKey.current ??= crypto.randomUUID();
      const order = {
        items: store.pricedCart.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          fulfillmentMode: item.fulfillmentMode,
          supplyMode: item.supplyMode,
          targetVariantId: item.targetVariantId,
          cylinderSaleMode: isRetailer ? item.mode : undefined,
        })),
        shippingName: form.name.trim(),
        shippingPhone: form.phone.trim(),
        shippingAddress: delivery ? form.address.trim() : STORE_PICKUP_ADDRESS,
        shippingCity: delivery ? form.city : "",
        shippingArea: (delivery && form.area) || undefined,
        lat: (delivery && form.lat) || undefined,
        lng: (delivery && form.lng) || undefined,
        customerNote: form.note.trim() || undefined,
        paymentMethod: payment.paymentMethod,
        checkout: {
          deliveryMode: delivery
            ? ("courier" as const)
            : ("self_pickup" as const),
          paymentPlan: payment.paymentPlan,
          paymentReference: payment.paymentReference,
          promotionCode: promotionCode || undefined,
          quoteVersion: quote.version,
          quoteExpiresAt: new Date(quote.expiresAt),
          idempotencyKey: idempotencyKey.current,
          invoiceContact: {
            name: form.name.trim(),
            phone: form.phone.trim(),
            email: buyer?.email || undefined,
          },
        },
      };
      return isRetailer
        ? orpc.shopOwner.placeWarehouseOrder.call({
            ...order,
            warehouseSlug: slug,
          })
        : orpc.warehouse.placeWarehouseSupplierOrder.call({
            ...order,
            warehouseKey: slug,
          });
    },
    onSuccess: (result) => {
      setLeaving(true);
      toast.success(result.message || "Order placed successfully!");
      idempotencyKey.current = null;
      actions.onClear();
      window.location.href = isRetailer
        ? `${getPortalUrl("shop")}/dashboard/orders`
        : `${getPortalUrl("warehouse")}/dashboard/purchases`;
    },
    onError: (error: Error & { code?: string }) => {
      toast.error(error.message || "Failed to place the order");
      // The totals moved on (a price change, or the quote expired): fetch
      // fresh ones so the summary updates and the next try matches.
      if (error.code === "CONFLICT") {
        void queryClient.invalidateQueries({
          queryKey: orpc.warehouse.getStorefrontCartOptions.key(),
        });
        void queryClient.invalidateQueries({
          queryKey: orpc.warehouse.getStorefrontCheckoutQuote.key(),
        });
      }
    },
  });

  const submit = () => {
    const problem =
      checkoutProblem(form, { delivery }) ??
      lines.find((line) => line.problem)?.problem;
    if (problem) {
      toast.error(problem);
      return;
    }
    orderMutation.mutate();
  };

  if (
    store.sessionPending ||
    !store.isHydrated ||
    warehousePending ||
    leaving
  ) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-5 animate-spin" aria-hidden="true" />
        {leaving ? "Opening your orders…" : "Preparing your checkout…"}
      </div>
    );
  }

  if (!warehouse || !store.orderMode || lines.length === 0) {
    const signedOut = !buyer;
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
        <h1 className="text-lg font-semibold">
          {!warehouse
            ? "Store not found"
            : signedOut
              ? "Log in to check out"
              : !store.orderMode
                ? "This account can't order here"
                : "Your cart is empty"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {store.orderMode && warehouse
            ? "Add some products to your cart before checking out."
            : "Retailers and other wholesalers order from this store."}
        </p>
        <Button asChild className="mt-5 h-10">
          <Link href={signedOut ? "/login" : storeHref}>
            {signedOut ? "Log in" : "Back to the store"}
          </Link>
        </Button>
      </div>
    );
  }

  const storeName = warehouse.warehouseName || warehouse.name;
  return (
    <CheckoutView
      title={`Direct order-${storeName}${warehouse.userCode ? `(${warehouse.userCode})` : ""}`}
      backHref={storeHref}
      form={form}
      onForm={update}
      lines={lines}
      actions={actions}
      totals={totals}
      delivery={{
        on: delivery,
        onChange: setDelivery,
        canSwitch:
          !settings || (settings.allowCourier && settings.allowSelfPickup),
      }}
      promotion={{
        input: promotionInput,
        applied: quoteQuery.isPlaceholderData
          ? null
          : (quote?.promotionCode ?? null),
        error: promotionCode ? (quoteQuery.error?.message ?? null) : null,
        applying: Boolean(promotionCode) && quoteQuery.isFetching,
        onInput: setPromotionInput,
        onApply: () => setPromotionCode(promotionInput.trim()),
        onClear: () => {
          setPromotionCode(null);
          setPromotionInput("");
        },
      }}
      payee="wholesaler"
      updating={quoteQuery.isFetching || !store.optionsReady}
      quoteError={promotionCode ? null : (quoteQuery.error?.message ?? null)}
      submitting={orderMutation.isPending}
      canSubmit={Boolean(quote) && !quoteQuery.isError}
      onSubmit={submit}
    />
  );
}
