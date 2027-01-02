import { consumerPhasePresentation } from "./consumer-order-presentation";

/** Where an open order stands before, or without, a shop. */
export type OpenOrderStage =
  | "collecting_offers"
  | "selecting_offer"
  | "confirmed"
  | "cancelled"
  | "no_offers"
  | "expired";

/** Same badge colours as the normal orders. */
export const openOrderStagePresentation: Record<
  OpenOrderStage,
  { label: string; description: string; badgeClassName: string }
> = {
  collecting_offers: {
    label: "Waiting for offers",
    description:
      "Shops near you are sending their prices. Choose one at any time.",
    badgeClassName: "border-amber-200 bg-amber-50 text-amber-800",
  },
  selecting_offer: {
    label: "Choose a shop",
    description: "The offers are in. Choose the shop you want to buy from.",
    badgeClassName: "border-blue-200 bg-blue-50 text-blue-800",
  },
  confirmed: consumerPhasePresentation.confirmed,
  cancelled: {
    ...consumerPhasePresentation.cancelled,
    description: "You cancelled this request.",
  },
  no_offers: {
    label: "No offers",
    description: "No shop sent an offer in time.",
    badgeClassName: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
  expired: {
    label: "Expired",
    description: "No shop was chosen in time, so the offers closed.",
    badgeClassName: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
};

type OpenOrderTracking = {
  stage: OpenOrderStage;
  createdAt: Date | string;
  offerDeadline: string | null;
  cancelledAt?: Date | string | null;
};

type TrackingStep = {
  key: string;
  label: string;
  completed: boolean;
  date: Date | string | null;
  tone?: "default" | "warning" | "danger";
  skipOnPhone?: boolean;
};

const offersStep = (completed: boolean, date: string | null): TrackingStep => ({
  key: "offers",
  label: "Shop offers",
  completed,
  date: completed ? date : null,
  // A phone shows four steps; the offers themselves come right below.
  skipOnPhone: true,
});

/** The normal order's steps, with the shops' offers after "Order placed". */
export function withOffersStep(
  steps: TrackingStep[],
  offerDeadline: string | null,
) {
  return [
    ...steps.slice(0, 1),
    offersStep(true, offerDeadline),
    ...steps.slice(1),
  ];
}

/** The steps of an open order that has no shop. */
export function getOpenOrderSteps({
  stage,
  createdAt,
  offerDeadline,
  cancelledAt,
}: OpenOrderTracking): TrackingStep[] {
  const placed: TrackingStep = {
    key: "placed",
    label: "Order placed",
    completed: true,
    date: createdAt,
  };
  if (stage === "collecting_offers" || stage === "selecting_offer") {
    return [
      placed,
      offersStep(stage === "selecting_offer", offerDeadline),
      {
        key: "confirmed",
        label: "Choose a shop",
        completed: false,
        date: null,
      },
      { key: "ready", label: "Ready", completed: false, date: null },
      { key: "delivered", label: "Delivered", completed: false, date: null },
    ];
  }
  const offersWereIn =
    stage === "expired" ||
    (stage === "cancelled" &&
      !!cancelledAt &&
      !!offerDeadline &&
      new Date(cancelledAt) >= new Date(offerDeadline));
  return [
    placed,
    ...(offersWereIn ? [offersStep(true, offerDeadline)] : []),
    {
      key: stage,
      label: openOrderStagePresentation[stage].label,
      completed: true,
      date: cancelledAt ?? null,
      tone: "danger",
    },
  ];
}
