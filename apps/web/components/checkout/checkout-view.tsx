"use client";

import { ArrowLeft, Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type FormEvent, useRef } from "react";
import { PromotionCodeControl } from "@/components/checkout/checkout-controls";
import type {
  CheckoutChannel,
  CheckoutFormValue,
  CheckoutPlan,
} from "@/components/checkout/checkout-form-state";
import {
  formatTaka,
  SaleHeader,
  type SaleLine,
  type SaleLineActions,
  SaleLines,
  SaleTotals,
  type SaleTotalsValue,
} from "@/components/checkout/sale-cart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { pinAddressText } from "@/lib/profile-address";
import { cn } from "@/lib/utils";

const AddressPicker = dynamic(
  () =>
    import("@/components/shared/address-picker").then(
      (module) => module.AddressPicker,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-60 items-center justify-center rounded-lg border bg-muted/40 text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  },
);

const PLANS: Array<{ value: CheckoutPlan; label: string }> = [
  { value: "pay_now", label: "Pay now" },
  { value: "pay_later", label: "Pay later" },
  { value: "cod", label: "COD" },
];

const CHANNELS: Array<{ value: CheckoutChannel; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "online", label: "Online pay" },
];

export type CheckoutPromotion = {
  input: string;
  applied: string | null;
  error: string | null;
  applying: boolean;
  onInput: (value: string) => void;
  onApply: () => void;
  onClear: () => void;
};

/** The buyer's saved addresses; the picked one fills the form. */
export type CheckoutSavedAddresses = {
  options: Array<{ id: string; label: string }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
};

/**
 * The client's checkout page (Check out.pdf, 2026-12-21), the same for a
 * consumer buying from a retailer and a business buying from a wholesaler:
 * address, map and payment on the left, the sale on the right.
 */
export function CheckoutView({
  title,
  intro,
  backHref,
  form,
  onForm,
  lines,
  actions,
  totals,
  delivery,
  savedAddresses,
  promotion,
  payee,
  updating,
  quoteError,
  submitting,
  submitLabel = "Place order",
  canSubmit = true,
  onSubmit,
}: {
  title: string;
  intro?: string;
  backHref: string;
  form: CheckoutFormValue;
  onForm: (change: Partial<CheckoutFormValue>) => void;
  lines: SaleLine[];
  actions: SaleLineActions;
  totals: SaleTotalsValue;
  /** Left out for an open order: the retailer's offer decides it. */
  delivery?: {
    on: boolean;
    onChange: (on: boolean) => void;
    canSwitch: boolean;
  };
  savedAddresses?: CheckoutSavedAddresses;
  promotion?: CheckoutPromotion;
  /** "retailer" or "wholesaler"; left out when nothing is paid here. */
  payee?: "retailer" | "wholesaler";
  updating?: boolean;
  quoteError?: string | null;
  submitting: boolean;
  submitLabel?: string;
  canSubmit?: boolean;
  onSubmit: () => void;
}) {
  const delivered = delivery?.on ?? true;
  // The pin fills the address until the buyer types their own.
  const pinnedAddress = useRef<string | null>(null);
  // The pin's address arrives later; compare it with what is typed by then.
  const typedAddress = useRef(form.address);
  typedAddress.current = form.address;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:py-8"
    >
      <Link
        href={backHref}
        className="inline-flex min-h-9 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Continue shopping
      </Link>
      <h1 className="mt-2 text-lg font-semibold uppercase sm:text-xl">
        {title}
      </h1>
      {intro ? (
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{intro}</p>
      ) : null}

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]">
        <section className="min-w-0 divide-y rounded-xl border bg-card">
          <div className="space-y-4 p-4 sm:p-5">
            <h2 className="text-sm font-semibold">
              {delivered ? "Delivery address and contact" : "Contact"}
            </h2>
            {delivered && savedAddresses && savedAddresses.options.length > 1 ? (
              <div className="space-y-1.5">
                <Label htmlFor="checkout-saved-address">Deliver to</Label>
                <Select
                  value={savedAddresses.selectedId ?? undefined}
                  onValueChange={savedAddresses.onSelect}
                >
                  <SelectTrigger
                    id="checkout-saved-address"
                    className="w-full min-w-0 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
                  >
                    <SelectValue placeholder="Choose a saved address" />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    surface="plain"
                    className="max-w-(--radix-select-trigger-width)"
                  >
                    {savedAddresses.options.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="checkout-name">Full name *</Label>
                <Input
                  id="checkout-name"
                  autoComplete="name"
                  value={form.name}
                  onChange={(event) => onForm({ name: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="checkout-phone">Phone *</Label>
                <Input
                  id="checkout-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(event) => onForm({ phone: event.target.value })}
                />
              </div>
            </div>
            {delivered ? (
              <div className="space-y-1.5">
                <Label htmlFor="checkout-address">Street address *</Label>
                <Textarea
                  id="checkout-address"
                  rows={2}
                  autoComplete="street-address"
                  placeholder="House, road, block, area…"
                  value={form.address}
                  onChange={(event) => onForm({ address: event.target.value })}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Delivery is off: you collect this order from the store.
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="checkout-note">Note</Label>
              <Textarea
                id="checkout-note"
                rows={2}
                value={form.note}
                onChange={(event) => onForm({ note: event.target.value })}
              />
            </div>
            {delivered ? (
              <AddressPicker
                key={savedAddresses?.selectedId ?? "new"}
                lat={form.lat}
                lng={form.lng}
                // A saved address without a pin is not where the buyer is now.
                autoLocate={!savedAddresses?.selectedId}
                hint="Or tap the map to set your location"
                height="clamp(220px, 30vw, 300px)"
                onLocationChange={(lat, lng) => onForm({ lat, lng })}
                onAddressResolved={(resolved) => {
                  const built = pinAddressText(resolved);
                  const untouched =
                    !typedAddress.current.trim() ||
                    typedAddress.current === pinnedAddress.current;
                  if (untouched && built) pinnedAddress.current = built;
                  onForm({
                    ...(untouched && built ? { address: built } : {}),
                    city: resolved.city,
                    area: resolved.area,
                    postalCode: resolved.postalCode,
                  });
                }}
              />
            ) : null}
          </div>

          {promotion ? (
            <div className="p-4 sm:p-5">
              <PromotionCodeControl
                value={promotion.input}
                appliedCode={promotion.applied}
                error={promotion.error}
                isApplying={promotion.applying}
                onChange={promotion.onInput}
                onApply={promotion.onApply}
                onClear={promotion.onClear}
              />
            </div>
          ) : null}

          {payee ? (
            <div className="space-y-4 p-4 sm:p-5">
              <h2 className="text-sm font-semibold">Payment method *</h2>
              <RadioGroup
                value={form.plan}
                onValueChange={(value) =>
                  onForm({ plan: value as CheckoutPlan })
                }
                className="grid grid-cols-3 gap-2"
                aria-label="Payment method"
              >
                {PLANS.map((plan) => (
                  <Label
                    key={plan.value}
                    htmlFor={`plan-${plan.value}`}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-2 font-medium sm:gap-2 sm:px-3",
                      form.plan === plan.value && "border-primary",
                    )}
                  >
                    <RadioGroupItem
                      id={`plan-${plan.value}`}
                      value={plan.value}
                    />
                    <span className="whitespace-nowrap">{plan.label}</span>
                  </Label>
                ))}
              </RadioGroup>
              {form.plan === "pay_now" ? (
                <div className="space-y-3">
                  <p className="text-sm">
                    Choose how you want to pay this {payee}:
                  </p>
                  <RadioGroup
                    value={form.channel}
                    onValueChange={(value) =>
                      onForm({ channel: value as CheckoutChannel })
                    }
                    className="flex flex-wrap gap-x-6 gap-y-3"
                    aria-label="How you pay"
                  >
                    {CHANNELS.map((channel) => (
                      <Label
                        key={channel.value}
                        htmlFor={`channel-${channel.value}`}
                        className="flex min-h-8 cursor-pointer items-center gap-2"
                      >
                        <RadioGroupItem
                          id={`channel-${channel.value}`}
                          value={channel.value}
                        />
                        {channel.label}
                      </Label>
                    ))}
                  </RadioGroup>
                  <Input
                    value={form.reference}
                    onChange={(event) =>
                      onForm({ reference: event.target.value })
                    }
                    maxLength={180}
                    placeholder="Payment ref…"
                    aria-label="Payment reference"
                  />
                  <p className="text-xs text-muted-foreground">
                    {form.channel === "cash"
                      ? "Cash is handed over at the store."
                      : "Enter the transaction ID of your payment."}{" "}
                    The {payee} confirms it.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside className="min-w-0 divide-y overflow-hidden rounded-xl border bg-card lg:sticky lg:top-20">
          <div className="px-4 py-3">
            <SaleHeader
              lines={lines}
              onClear={actions.onClear}
              busy={actions.busy}
            />
          </div>
          <SaleLines lines={lines} actions={actions} />
          {delivery ? (
            <SaleTotals
              totals={totals}
              delivery={delivery}
              paid={form.plan === "pay_now" ? totals.total : 0}
              updating={updating}
            />
          ) : (
            <div className="flex items-center justify-between bg-muted/40 px-4 py-3 text-sm font-semibold">
              <span>Subtotal</span>
              <span className="tabular-nums">
                {formatTaka(totals.subtotal)}
              </span>
            </div>
          )}
          <div className="space-y-2 p-4">
            {quoteError ? (
              <p className="text-sm text-destructive" role="alert">
                {quoteError}
              </p>
            ) : null}
            <Button
              type="submit"
              className="h-11 w-full"
              disabled={submitting || updating || !canSubmit}
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {submitLabel}
            </Button>
          </div>
        </aside>
      </div>
    </form>
  );
}
