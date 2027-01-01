"use client";

import type { OrderWithItems } from "@bikalpo-project/db/schema";
import { type ReactNode, useState } from "react";
import {
  LIST_PAGE_SIZE,
  ListFooter,
} from "@/components/features/lists/list-footer";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OrderCard } from "./order-card";

export type ConsumerOrder = OrderWithItems & {
  journey: {
    phase: string;
    fulfillmentMode: "internal_delivery" | "self_pickup" | null;
  };
};

const inPhases =
  (...phases: string[]) =>
  (order: ConsumerOrder) =>
    phases.includes(order.journey.phase);

const TABS: OrderTab<ConsumerOrder>[] = [
  { key: "all", label: "All" },
  { key: "to-confirm", label: "To Confirm", has: inPhases("placed") },
  {
    key: "active",
    label: "Active",
    has: inPhases(
      "confirmed",
      "preparing",
      "out_for_delivery",
      "delivery_issue",
    ),
  },
  { key: "delivered", label: "Delivered", has: inPhases("delivered") },
  { key: "cancelled", label: "Cancelled", has: inPhases("cancelled") },
  { key: "returned", label: "Returned", has: inPhases("returned") },
];

/** My Orders: one list, newest first, with a tab for each group of stages. */
export function OrderTabs({ orders }: { orders: ConsumerOrder[] }) {
  return (
    <OrderListTabs
      orders={orders}
      tabs={TABS}
      renderOrder={(order) => <OrderCard key={order.id} order={order} />}
    />
  );
}

export type OrderTab<T> = {
  key: string;
  label: string;
  /** Which orders the tab holds; left out for all of them. */
  has?: (order: T) => boolean;
};

const ordersIn = <T,>(orders: T[], { has }: OrderTab<T>) =>
  has ? orders.filter(has) : orders;

/** The tabs and list of a buyer's orders, normal or open. */
export function OrderListTabs<T>({
  orders,
  tabs,
  renderOrder,
}: {
  orders: T[];
  tabs: OrderTab<T>[];
  renderOrder: (order: T) => ReactNode;
}) {
  const [active, setActive] = useState("all");
  const [page, setPage] = useState(1);
  const tab = tabs.find((item) => item.key === active) ?? tabs[0];
  const shown = ordersIn(orders, tab);

  return (
    <Tabs
      value={active}
      onValueChange={(next) => {
        setActive(next);
        setPage(1);
      }}
      className="gap-3"
    >
      {/* The tabs are wider than a phone, so there they slide sideways. */}
      <TabsList className="h-10 w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] sm:w-fit [&::-webkit-scrollbar]:hidden">
        {tabs.map((item) => (
          <TabsTrigger
            key={item.key}
            value={item.key}
            // Brings a half-hidden tab, and the one after it, into view.
            onClick={(event) =>
              event.currentTarget.scrollIntoView({
                behavior: "smooth",
                block: "nearest",
                inline: "center",
              })
            }
            className="flex-none gap-1 px-2.5 text-xs sm:px-3 sm:text-sm"
          >
            {item.label}
            <span className="text-muted-foreground tabular-nums">
              {ordersIn(orders, item).length}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent
        value={tab.key}
        className="overflow-hidden rounded-lg border bg-card"
      >
        {shown.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">
            {tab.key === "all"
              ? "You have not ordered anything yet."
              : "No orders here."}
          </p>
        ) : (
          <ul className="divide-y">
            {shown
              .slice((page - 1) * LIST_PAGE_SIZE, page * LIST_PAGE_SIZE)
              .map(renderOrder)}
          </ul>
        )}
        <ListFooter
          page={page}
          total={shown.length}
          noun="order"
          onPageChange={setPage}
        />
      </TabsContent>
    </Tabs>
  );
}
