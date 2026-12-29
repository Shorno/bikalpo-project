export const consumerJourneySteps = [
  {
    key: "placed",
    label: "Order placed",
    description: "We received your order.",
  },
  {
    key: "confirmed",
    label: "Store confirmed",
    description: "The store accepted your order.",
  },
  {
    key: "preparing",
    label: "Preparing",
    description: "Your invoice and delivery are being prepared.",
  },
  {
    key: "out_for_delivery",
    label: "Out for delivery",
    description: "Your rider is bringing the order to you.",
  },
  {
    key: "delivered",
    label: "Delivered",
    description: "Delivery was verified and completed.",
  },
] as const;

export type ConsumerFulfillmentMode = "internal_delivery" | "self_pickup";

export function getConsumerJourneySteps(
  mode: ConsumerFulfillmentMode | null | undefined,
) {
  if (mode !== "self_pickup") return consumerJourneySteps;
  // A pickup has no step between Preparing and Picked up (client's drawing);
  // the order's status says "Ready for pickup" meanwhile.
  return consumerJourneySteps.map((step) => {
    if (step.key === "delivered") {
      return {
        ...step,
        label: "Picked up",
        description: "Your pickup was verified at the shop.",
      };
    }
    return step;
  });
}

export type ConsumerPhase =
  | (typeof consumerJourneySteps)[number]["key"]
  | "cancelled"
  | "delivery_issue"
  | "returned";

export const consumerPhasePresentation: Record<
  ConsumerPhase,
  {
    label: string;
    description: string;
    badgeClassName: string;
  }
> = {
  placed: {
    label: "Order placed",
    description: "Your order is waiting for the store to confirm it.",
    badgeClassName: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
  confirmed: {
    label: "Store confirmed",
    description: "The store has accepted your order and will prepare it next.",
    badgeClassName: "border-blue-200 bg-blue-50 text-blue-800",
  },
  preparing: {
    label: "Preparing",
    description: "The store is getting your order ready.",
    badgeClassName: "border-violet-200 bg-violet-50 text-violet-700",
  },
  out_for_delivery: {
    label: "Out for delivery",
    description: "Your rider is on the way. Keep your delivery code ready.",
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
  },
  delivered: {
    label: "Delivered",
    description: "You received this order.",
    badgeClassName: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  cancelled: {
    label: "Cancelled",
    description: "This order was cancelled. Nothing will be delivered.",
    badgeClassName: "border-red-200 bg-red-50 text-red-800",
  },
  delivery_issue: {
    label: "Delivery issue",
    description:
      "The delivery could not be completed. The store can arrange another attempt.",
    badgeClassName: "border-red-200 bg-red-50 text-red-800",
  },
  returned: {
    label: "Returned",
    description:
      "This order was returned to the store and will not be delivered.",
    badgeClassName: "border-slate-300 bg-slate-100 text-slate-800",
  },
};

export function getConsumerPhasePresentation(phase: string) {
  return getConsumerPhasePresentationForMode(phase, null);
}

export function getConsumerPhasePresentationForMode(
  phase: string,
  mode: ConsumerFulfillmentMode | null | undefined,
) {
  const base =
    consumerPhasePresentation[phase as ConsumerPhase] ??
    consumerPhasePresentation.placed;
  if (mode !== "self_pickup") return base;
  if (phase === "out_for_delivery") {
    return {
      ...base,
      label: "Ready for pickup",
      description: "Your order is ready at the retailer's shop.",
    };
  }
  if (phase === "delivered") {
    return {
      ...base,
      label: "Picked up",
      description: "Your pickup was verified at the shop.",
    };
  }
  return base;
}

type PresentedOrder = {
  cancelKind?: string | null;
  cancelledAt?: Date | string | null;
};
type PresentedJourney = {
  phase: string;
  fulfillmentMode: ConsumerFulfillmentMode | null;
};

/** An order's status for its buyer. A store's refusal is not "Cancelled". */
export function getConsumerOrderPresentation(
  order: PresentedOrder,
  journey: PresentedJourney,
) {
  if (journey.phase === "cancelled" && order.cancelKind === "rejected") {
    return {
      ...consumerPhasePresentation.cancelled,
      label: "Not accepted",
      description: "The store could not accept this order.",
    };
  }
  return getConsumerPhasePresentationForMode(
    journey.phase,
    journey.fulfillmentMode,
  );
}

/**
 * The tracking steps for the shared order stepper. An order that ended early
 * stops at what happened to it, without the steps it never reached.
 */
export function getConsumerTrackingSteps(
  order: PresentedOrder,
  journey: PresentedJourney & {
    steps: { key: string; state: string; completedAt: Date | string | null }[];
  },
) {
  const copy = getConsumerJourneySteps(journey.fulfillmentMode);
  const ended = ["cancelled", "returned"].includes(journey.phase);
  const steps = journey.steps
    .filter((step) => !ended || step.state !== "upcoming")
    .map((step) => {
      const failed =
        journey.phase === "delivery_issue" && step.state === "current";
      return {
        key: step.key,
        label: copy.find((item) => item.key === step.key)?.label ?? step.key,
        // The last step is done as soon as it is reached.
        completed: step.state === "complete" || journey.phase === "delivered",
        date: step.completedAt,
        tone: failed ? ("warning" as const) : ("default" as const),
      };
    });
  if (!ended) return steps;
  return [
    ...steps,
    {
      key: journey.phase,
      label: getConsumerOrderPresentation(order, journey).label,
      completed: true,
      date: order.cancelledAt ?? null,
      tone: "danger" as const,
    },
  ];
}

type OrderLine = {
  productName: string;
  productSize?: string | null;
  cylinderSaleMode?: string | null;
  exchangeCreditAmount?: string | number | null;
  quantity: number;
  modifiedQty?: number | null;
  totalPrice: string | number;
};

/** "12 KG cylinder · Exchange": New is said only where Exchange was offered. */
export function consumerLineDetails(
  line: Pick<
    OrderLine,
    "productSize" | "cylinderSaleMode" | "exchangeCreditAmount"
  >,
) {
  const saleType =
    line.cylinderSaleMode === "exchange"
      ? "Exchange"
      : Number(line.exchangeCreditAmount ?? 0) > 0
        ? "New"
        : null;
  return [line.productSize, saleType].filter(Boolean).join(" · ");
}

/** The product that names an order in the list: its largest amount. */
export function mainOrderLine<T extends OrderLine>(lines: readonly T[]) {
  return lines.reduce<T | null>(
    (main, line) =>
      !main || Number(line.totalPrice) > Number(main.totalPrice) ? line : main,
    null,
  );
}

/** How many different products an order has, whatever their quantities. */
export function orderProductCount(
  lines: readonly { productId: number | null; productName: string }[],
) {
  return new Set(lines.map((line) => line.productId ?? line.productName)).size;
}

export function isTerminalConsumerPhase(phase: string) {
  return ["delivered", "cancelled", "returned"].includes(phase);
}
