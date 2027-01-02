"use client";

import { OrderRow } from "@/components/account/order-card";
import { OrderListTabs, type OrderTab } from "@/components/account/order-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useOpenOrderHistory } from "@/hooks/use-customer-api";
import { getConsumerOrderPresentation } from "@/lib/consumer-order-presentation";
import { openOrderStagePresentation } from "@/lib/open-order-presentation";
import { formatPrice } from "@/utils/currency";

type OpenOrder = NonNullable<
  ReturnType<typeof useOpenOrderHistory>["data"]
>["history"][number];

const isLive = (entry: OpenOrder) =>
  ["collecting_offers", "selecting_offer"].includes(entry.requestStage) ||
  // A shop is chosen but has not accepted yet.
  entry.fulfillmentStatus === "pending";
const isAccepted = (entry: OpenOrder) =>
  entry.requestStage === "confirmed" && !isLive(entry);

const TABS: OrderTab<OpenOrder>[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active", has: isLive },
  { key: "accepted", label: "Accepted", has: isAccepted },
  {
    key: "closed",
    label: "Closed",
    has: (entry) => !isLive(entry) && !isAccepted(entry),
  },
];

/** Open Orders: the same list as My Orders. */
export function ConsumerOpenOrderHistory() {
  const { data, isLoading } = useOpenOrderHistory();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-10 w-full sm:w-80" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }
  if (!data) {
    return (
      <p role="alert" className="py-12 text-center text-sm text-destructive">
        Your open orders could not be loaded. Please try again.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">Open Orders</h1>
      <OrderListTabs
        orders={data.history}
        tabs={TABS}
        renderOrder={(entry) => (
          <OrderRow
            key={entry.orderId}
            order={{ ...entry, shopId: entry.reorderShopId }}
            href={`/account/open-orders/${entry.orderId}`}
            // Until a shop is chosen the price is only an estimate.
            total={
              entry.finalTotal == null
                ? `Est. ${formatPrice(entry.referenceSubtotal)}`
                : formatPrice(entry.finalTotal)
            }
            status={
              entry.journey
                ? getConsumerOrderPresentation(entry, entry.journey)
                : openOrderStagePresentation[entry.requestStage]
            }
            canReorder={entry.canReorder}
          />
        )}
      />
    </div>
  );
}
