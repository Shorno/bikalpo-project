"use client";

import { authorizeShopPermission } from "@bikalpo-project/auth/shop-permissions";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useShopOpenOrderUpdates } from "@/hooks/use-open-order-socket";
import { useSellerOfferStore } from "@/hooks/use-seller-offer-store";
import {
  useOpenOrderHistory,
  useOpenOrderOffer,
  useOpenOrderPool,
} from "@/hooks/use-shop-owner-api";
import { useShopMyAccess } from "@/hooks/use-shop-staff-api";
import { orpc } from "@/utils/orpc";
import { SellerOfferDialog } from "./seller-offer-dialog";

/**
 * A new open order fills the retailer's screen on any dashboard page as soon
 * as a customer sends it (client 2027-01-02). The same screen opens from the
 * Open Orders list.
 */
export function SellerOfferHost() {
  const access = useShopMyAccess();
  const can = (action: "view" | "create" | "delete") =>
    access.data
      ? authorizeShopPermission(
          access.data.permissions,
          "shop_open_orders",
          action,
        )
      : false;
  return can("view") ? (
    <Host canSubmit={can("create")} canWithdraw={can("delete")} />
  ) : null;
}

type Access = { canSubmit: boolean; canWithdraw: boolean };

function Host({ canSubmit, canWithdraw }: Access) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const selectedOrders = useRef(new Set<number>());
  const shownOrderId = useRef<number | null>(null);
  const { open, closed, show, close } = useSellerOfferStore();
  const { data } = useOpenOrderPool();
  const pool = data?.pool;
  useShopOpenOrderUpdates(
    () => {
      for (const key of [
        orpc.shopOwner.getOpenOrderPool.key(),
        orpc.shopOwner.getOpenOrderHistory.key(),
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
    (orderId) => {
      selectedOrders.current.add(orderId);
      void queryClient.invalidateQueries({
        queryKey: orpc.shopOwner.getIncomingOrders.key(),
      });
      toast.success("A customer selected your offer.", {
        description: "Accept or reject the order.",
        duration: 15_000,
        action: {
          label: "View order",
          onClick: () => router.push(`/dashboard/incoming-orders/${orderId}`),
        },
      });
    },
  );

  const activeId = open && !open.past ? open.bidId : null;
  const offer = pool?.find((entry) => entry.bidId === activeId);

  useEffect(() => {
    if (!pool) return;
    if (!open) {
      const next = canSubmit
        ? pool.find(
            (entry) =>
              entry.status === "available" &&
              !closed.includes(entry.bidId) &&
              entry.offerDeadline !== null &&
              new Date(entry.offerDeadline).getTime() > Date.now(),
          )
        : undefined;
      if (next) show(next.bidId);
      return;
    }
    if (offer) shownOrderId.current = offer.orderId;
    // Chosen, cancelled or out of time while it was on the screen.
    if (activeId !== null && !offer) {
      close();
      const orderId = shownOrderId.current;
      if (orderId === null || !selectedOrders.current.has(orderId)) {
        toast.info("This open order has closed.");
      }
    }
  }, [pool, open, closed, canSubmit, activeId, offer, show, close]);

  if (open?.past) return <PastOffer bidId={open.bidId} onClose={close} />;
  return offer ? (
    <SellerOfferDialog
      key={offer.bidId}
      offer={offer}
      canSubmit={canSubmit}
      canWithdraw={canWithdraw}
      onClose={close}
    />
  ) : null;
}

function PastOffer({ bidId, onClose }: { bidId: number; onClose: () => void }) {
  const { data: offer, isError } = useOpenOrderOffer(bidId);
  const history = useOpenOrderHistory();
  const entry = history.data?.history.find((row) => row.offerId === bidId);

  useEffect(() => {
    if (!isError) return;
    toast.error("This offer could not be loaded.");
    onClose();
  }, [isError, onClose]);

  return offer && entry ? (
    <SellerOfferDialog
      offer={offer}
      outcome={entry.outcome}
      canSubmit={false}
      canWithdraw={false}
      onClose={onClose}
    />
  ) : null;
}
