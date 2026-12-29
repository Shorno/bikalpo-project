"use client";

import { useCallback, useEffect, useState } from "react";

/** What the client's checkout asks for (Check out.pdf, 2026-12-21). */
export type CheckoutPlan = "pay_now" | "pay_later" | "cod";
export type CheckoutChannel = "cash" | "bank" | "online";

export type CheckoutFormValue = {
  name: string;
  phone: string;
  address: string;
  note: string;
  /** From the map pin; the page no longer asks for a city or an area. */
  lat: string;
  lng: string;
  city: string;
  area: string;
  postalCode: string;
  plan: CheckoutPlan;
  channel: CheckoutChannel;
  reference: string;
};

const EMPTY: CheckoutFormValue = {
  name: "",
  phone: "",
  address: "",
  note: "",
  lat: "",
  lng: "",
  city: "",
  area: "",
  postalCode: "",
  plan: "cod",
  channel: "cash",
  reference: "",
};

/** The form, filled once with what the buyer's account already knows. */
export function useCheckoutFormValue(
  prefill: Partial<CheckoutFormValue> | null,
) {
  const [form, setForm] = useState(EMPTY);
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (!prefill || filled) return;
    setFilled(true);
    setForm((current) => ({ ...current, ...prefill }));
  }, [filled, prefill]);
  const update = useCallback(
    (change: Partial<CheckoutFormValue>) =>
      setForm((current) => ({ ...current, ...change })),
    [],
  );
  return { form, update, filled };
}

const CHANNEL_METHOD = {
  cash: "cash",
  bank: "bank_transfer",
  online: "card",
} as const;

/** The order API's payment method and plan for what the buyer picked. */
export function checkoutPayment(
  form: Pick<CheckoutFormValue, "plan" | "channel" | "reference">,
) {
  if (form.plan === "pay_now") {
    return {
      paymentPlan: "pay_now" as const,
      paymentMethod: CHANNEL_METHOD[form.channel],
      paymentReference: form.reference.trim() || undefined,
    };
  }
  return {
    paymentPlan: "pay_later" as const,
    paymentMethod: form.plan === "cod" ? ("cash_on_delivery" as const) : null,
    paymentReference: undefined,
  };
}

/** The first thing still missing, or null when the order can be placed. */
export function checkoutProblem(
  form: CheckoutFormValue,
  options: { delivery: boolean; needsPin?: boolean },
) {
  if (!form.name.trim()) return "Enter your full name";
  if (!form.phone.trim()) return "Enter your phone number";
  if (options.delivery && !form.address.trim()) {
    return "Enter your street address";
  }
  if (options.needsPin && !(form.lat && form.lng)) {
    return "Set your location on the map";
  }
  return null;
}

/** Kept on the order when the buyer collects it. */
export const STORE_PICKUP_ADDRESS = "Collect from store";

const DELIVERY_KEY = "checkout-delivery";

/** Delivery on or off, kept from the cart to the checkout page. */
export function useDeliveryChoice() {
  const [on, setOn] = useState(true);
  const read = useCallback(() => {
    try {
      setOn(window.sessionStorage.getItem(DELIVERY_KEY) !== "off");
    } catch {
      setOn(true);
    }
  }, []);
  useEffect(() => {
    read();
  }, [read]);
  const change = useCallback((next: boolean) => {
    setOn(next);
    try {
      window.sessionStorage.setItem(DELIVERY_KEY, next ? "on" : "off");
    } catch {
      // Private windows without storage keep the choice on this page only.
    }
  }, []);
  return [on, change] as const;
}
