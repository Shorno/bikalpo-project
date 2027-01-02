"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrderByNumber } from "@/hooks/use-customer-api";
import {
  getConsumerOrderPresentation,
  getConsumerTrackingSteps,
} from "@/lib/consumer-order-presentation";
import { OrderDetailView } from "./order-detail-view";

interface OrderDetailClientProps {
  orderNumber: string;
  store?: { shopId: string; viewerId: string; backHref: string; name: string };
}

export function OrderDetailSkeleton() {
  return (
    <div
      className="mx-auto max-w-6xl space-y-6"
      role="status"
      aria-label="Loading order details"
    >
      <Skeleton className="h-5 w-28" />
      <div className="space-y-3">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function OrderDetailClient({
  orderNumber,
  store,
}: OrderDetailClientProps) {
  const { data, isLoading, isError, error, refetch } = useOrderByNumber(
    orderNumber,
    store,
  );

  useEffect(() => {
    if (
      isError &&
      (!store || (error as { code?: string })?.code === "NOT_FOUND")
    )
      notFound();
  }, [isError, error, store]);

  if (isLoading) return <OrderDetailSkeleton />;
  if (isError && store)
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-10">
        <p role="alert">We couldn’t load this order. Please try again.</p>
        <Button onClick={() => void refetch()}>Try again</Button>
        <Link href={store.backHref} className="ml-4 text-primary underline">
          Back to {store.name}
        </Link>
      </div>
    );
  if (!data?.order || !data.journey) return null;

  const { order, journey } = data;
  return (
    <OrderDetailView
      order={order}
      journey={journey}
      paymentReference={data.paymentReference}
      status={getConsumerOrderPresentation(order, journey)}
      steps={getConsumerTrackingSteps(order, journey)}
      backHref={store?.backHref ?? "/account/orders"}
      backLabel={store ? `Back to ${store.name}` : "Back"}
    />
  );
}
