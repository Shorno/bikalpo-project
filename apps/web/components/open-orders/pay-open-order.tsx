"use client";

import { Loader2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  type CheckoutChannel,
  checkoutPayment,
} from "@/components/checkout/checkout-form-state";
import { PaymentChannelFields } from "@/components/checkout/payment-channel-fields";
import { Button } from "@/components/ui/button";
import { usePayOpenOrder } from "@/hooks/use-customer-api";
import { formatPrice } from "@/utils/currency";

/** Paying an open order, once its shop has accepted it (client 2027-01-02). */
export function PayOpenOrder({
  orderId,
  total,
}: {
  orderId: number;
  total: string;
}) {
  const pay = usePayOpenOrder();
  const [form, setForm] = useState<{
    channel: CheckoutChannel;
    reference: string;
  }>({ channel: "cash", reference: "" });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const { paymentMethod, paymentReference } = checkoutPayment({
      ...form,
      plan: "pay_now",
    });
    if (!paymentMethod || paymentMethod === "cash_on_delivery") return;
    pay.mutate({ orderId, paymentMethod, paymentReference });
  };

  return (
    <form onSubmit={submit} className="space-y-3 border-t pt-3">
      <PaymentChannelFields
        {...form}
        payee="retailer"
        onChange={(change) => setForm((current) => ({ ...current, ...change }))}
      />
      <Button type="submit" className="h-11 w-full" disabled={pay.isPending}>
        {pay.isPending ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : null}
        Pay {formatPrice(total)}
      </Button>
    </form>
  );
}
