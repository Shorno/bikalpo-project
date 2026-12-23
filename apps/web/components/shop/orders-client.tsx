/**
 * Client component for customer orders using Customer API
 */
"use client";

import { OrderTabs } from "@/components/account/order-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyOrders } from "@/hooks/use-customer-api";

export function OrdersClient() {
  const { data, isLoading, isError } = useMyOrders();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div>
          <Skeleton className="h-8 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600">Failed to load orders</p>
      </div>
    );
  }

  const orders = data?.orders || [];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight">My Orders</h1>
      <OrderTabs orders={orders} />
    </div>
  );
}
