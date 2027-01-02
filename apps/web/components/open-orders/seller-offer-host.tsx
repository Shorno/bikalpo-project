"use client";

import { authorizeShopPermission } from "@bikalpo-project/auth/shop-permissions";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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
import { type SellerOffer, SellerOfferDialog } from "./seller-offer-dialog";

/**
 * A new open order fills the retailer's screen on any dashboard page as soon
 * as a customer sends it (client 2027-01-02). The same screen opens from the
 * Open Orders list. An offer that was sent stays on the screen: when the
 * customer chooses it the order page takes its place, else it shows how the
 * request ended.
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
  /** The sent offer on the screen, kept after its request has closed. */
  const [sent, setSent] = useState<SellerOffer | null>(null);
  const sentOrderId = useRef<number | null>(null);
  sentOrderId.current = sent?.orderId ?? null;
  const { open, closed, show, close } = useSellerOfferStore();
  const { data } = useOpenOrderPool();
  const pool = data?.pool;
  const openOrder = useCallback(
    (orderId: number) => {
      setSent(null);
      close();
      router.push(`/dashboard/incoming-orders/${orderId}`);
    },
    [close, router],
  );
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
      void queryClient.invalidateQueries({
        queryKey: orpc.shopOwner.getIncomingOrders.key(),
      });
      const isOnScreen = sentOrderId.current === orderId;
      toast.success("A customer selected your offer.", {
        description: "Accept or reject the order.",
        ...(isOnScreen
          ? {}
          : {
              duration: 15_000,
              action: {
                label: "View order",
                onClick: () =>
                  router.push(`/dashboard/incoming-orders/${orderId}`),
              },
            }),
      });
      if (isOnScreen) openOrder(orderId);
    },
  );

  const activeId = open && !open.past ? open.bidId : null;
  const offer = pool?.find((entry) => entry.bidId === activeId);

  // A request the seller has neither answered nor closed.
  const waiting = canSubmit
    ? pool?.find(
        (entry) =>
          entry.status === "available" &&
          entry.bidId !== open?.bidId &&
          !closed.includes(entry.bidId) &&
          entry.offerDeadline !== null &&
          new Date(entry.offerDeadline).getTime() > Date.now(),
      )
    : undefined;

  useEffect(() => {
    if (!pool) return;
    if (!open) {
      setSent(null);
      if (waiting) show(waiting.bidId);
      return;
    }
    if (offer) {
      setSent(offer.status === "submitted" ? offer : null);
      return;
    }
    // Chosen, cancelled or out of time while it was on the screen.
    if (activeId !== null && sent?.bidId !== activeId) {
      close();
      toast.info("This open order has closed.");
    }
  }, [pool, open, waiting, activeId, offer, sent, show, close]);

  const next = waiting && {
    orderNumber: waiting.orderNumber,
    open: () => show(waiting.bidId),
  };
  if (open?.past) return <PastOffer bidId={open.bidId} onClose={close} />;
  if (offer) {
    return (
      <SellerOfferDialog
        key={offer.bidId}
        offer={offer}
        canSubmit={canSubmit}
        canWithdraw={canWithdraw}
        next={next}
        onClose={close}
      />
    );
  }
  return sent && sent.bidId === activeId ? (
    <ClosedOffer
      key={sent.bidId}
      offer={sent}
      next={next}
      onChosen={openOrder}
      onClose={close}
    />
  ) : null;
}

/** The sent offer once its request has left the list: how did it end? */
function ClosedOffer({
  offer,
  next,
  onChosen,
  onClose,
}: {
  offer: SellerOffer;
  next?: { orderNumber: string; open: () => void };
  onChosen: (orderId: number) => void;
  onClose: () => void;
}) {
  const history = useOpenOrderHistory();
  const outcome = history.data?.history.find(
    (row) => row.offerId === offer.bidId,
  )?.outcome;
  const { refetch } = history;

  useEffect(() => {
    void refetch();
  }, [refetch]);
  useEffect(() => {
    if (outcome === "accepted") onChosen(offer.orderId);
  }, [outcome, offer.orderId, onChosen]);

  return (
    <SellerOfferDialog
      offer={offer}
      outcome={outcome}
      canSubmit={false}
      canWithdraw={false}
      next={next}
      onClose={onClose}
    />
  );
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
