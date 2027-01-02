"use client";

import type { CheckoutChannel } from "@/components/checkout/checkout-form-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const CHANNELS: Array<{ value: CheckoutChannel; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "online", label: "Online pay" },
];

/** Cash, Bank or Online pay with its reference, at checkout and after it. */
export function PaymentChannelFields({
  channel,
  reference,
  payee,
  onChange,
}: {
  channel: CheckoutChannel;
  reference: string;
  payee: "retailer" | "wholesaler";
  onChange: (change: {
    channel?: CheckoutChannel;
    reference?: string;
  }) => void;
}) {
  return (
    <>
      <RadioGroup
        value={channel}
        onValueChange={(value) =>
          onChange({ channel: value as CheckoutChannel })
        }
        className="flex flex-wrap gap-x-6 gap-y-3"
        aria-label="How you pay"
      >
        {CHANNELS.map((option) => (
          <Label
            key={option.value}
            htmlFor={`channel-${option.value}`}
            className="flex min-h-8 cursor-pointer items-center gap-2"
          >
            <RadioGroupItem
              id={`channel-${option.value}`}
              value={option.value}
            />
            {option.label}
          </Label>
        ))}
      </RadioGroup>
      <Input
        value={reference}
        onChange={(event) => onChange({ reference: event.target.value })}
        maxLength={180}
        placeholder="Payment ref…"
        aria-label="Payment reference"
      />
      <p className="text-xs text-muted-foreground">
        {channel === "cash"
          ? "Cash is handed over at the store."
          : "Enter the transaction ID of your payment."}{" "}
        The {payee} confirms it.
      </p>
    </>
  );
}
