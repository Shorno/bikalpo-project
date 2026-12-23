/**
 * An offer's status as the seller sees it. "limit_reached" is worked out from
 * its uses and never stored, so a higher limit runs the offer again.
 */
export function offerStatus(
  offer: {
    status: string;
    startDate: Date;
    endDate: Date;
    maximumLimit: number | null;
  },
  uses: number,
  now = Date.now(),
) {
  if (offer.status === "draft") return "draft" as const;
  if (offer.endDate.getTime() <= now) return "expired" as const;
  if (offer.startDate.getTime() > now) return "scheduled" as const;
  if (offer.maximumLimit != null && uses >= offer.maximumLimit) {
    return "limit_reached" as const;
  }
  return "active" as const;
}
