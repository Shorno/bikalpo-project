import { Ban, CheckCircle2, Clock, Send, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type SellerOfferStatus =
  | "action_required"
  | "submitted"
  | "waiting"
  | "accepted"
  | "not_selected"
  | "withdrawn"
  | "expired";

const STATUS = {
  action_required: {
    label: "Action required",
    icon: Clock,
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
  submitted: {
    label: "Offer submitted",
    icon: Send,
    className: "border-blue-200 bg-blue-50 text-blue-800",
  },
  waiting: {
    label: "Customer is choosing",
    icon: Clock,
    className: "border-blue-200 bg-blue-50 text-blue-800",
  },
  accepted: {
    label: "Selected",
    icon: CheckCircle2,
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  not_selected: {
    label: "Not selected",
    icon: XCircle,
    className: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
  withdrawn: {
    label: "Withdrawn",
    icon: Ban,
    className: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
  expired: {
    label: "Expired",
    icon: Clock,
    className: "border-zinc-200 bg-zinc-50 text-zinc-700",
  },
} as const;

/** Where an active offer stands. */
export function activeOfferStatus(
  offer: { status: string },
  timeIsUp: boolean,
): SellerOfferStatus {
  if (offer.status !== "submitted") return "action_required";
  return timeIsUp ? "waiting" : "submitted";
}

/** In a phone list only the icon shows (user 2026-12-23). */
export function SellerOfferStatusBadge({
  status,
  iconOnly = false,
}: {
  status: SellerOfferStatus;
  iconOnly?: boolean;
}) {
  const { label, icon: Icon, className } = STATUS[status];
  return (
    <Badge
      variant="outline"
      title={label}
      className={cn("rounded-md", className, iconOnly && "size-7 p-0")}
    >
      {iconOnly ? (
        <>
          <Icon className="size-3.5" aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </>
      ) : (
        label
      )}
    </Badge>
  );
}
