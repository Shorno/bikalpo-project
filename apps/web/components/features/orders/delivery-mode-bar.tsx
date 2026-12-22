"use client";

import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/** Self Pickup · Internal Delivery · 3rd Party Delivery (client mockup). */
export type DeliveryOption =
  | "self_pickup"
  | "internal_delivery"
  | "third_party";

/**
 * Self Pickup · Internal Delivery · 3rd Party Delivery, in one row, with the
 * full labels on a phone too (client mobile document 2026-12-18): smaller
 * text there, and a label may take two lines rather than leave the row.
 */
export function DeliveryModeBar({
  value,
  onChange,
  disabled,
  pickupUnavailable,
}: {
  value: DeliveryOption;
  onChange: (value: DeliveryOption) => void;
  disabled?: boolean;
  /** Why Self Pickup can't be chosen, when it can't. */
  pickupUnavailable?: string;
}) {
  const isMobile = useIsMobile();
  const options: {
    value: DeliveryOption;
    label: string;
    soon?: boolean;
    blocked?: string;
  }[] = [
    {
      value: "self_pickup",
      label: "Self Pickup",
      blocked: pickupUnavailable,
    },
    { value: "internal_delivery", label: "Internal Delivery" },
    { value: "third_party", label: "3rd Party Delivery", soon: true },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Delivery mode"
      className={cn(
        "flex flex-nowrap items-center",
        isMobile ? "justify-between gap-2" : "gap-x-6",
      )}
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled || option.soon || !!option.blocked}
            title={
              option.soon
                ? `${option.label}: coming soon`
                : (option.blocked ?? option.label)
            }
            aria-label={option.label}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex items-center font-medium disabled:cursor-not-allowed disabled:opacity-50",
              isMobile
                ? "min-w-0 gap-1.5 text-left text-xs leading-tight"
                : "shrink-0 gap-2 whitespace-nowrap text-sm",
            )}
          >
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full border-2",
                selected
                  ? "border-violet-600 bg-violet-600"
                  : "border-muted-foreground/40",
              )}
            >
              {selected ? (
                <span className="size-1.5 rounded-full bg-white" />
              ) : null}
            </span>
            {option.label}
            {option.soon && !isMobile ? (
              <span className="text-xs font-normal text-muted-foreground">
                (coming soon)
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
