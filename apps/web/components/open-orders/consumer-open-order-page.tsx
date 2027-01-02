"use client";

import { notFound } from "next/navigation";
import { useState } from "react";
import { OrderDetailSkeleton } from "@/components/shop/order-detail-client";
import { OrderDetailView } from "@/components/shop/order-detail-view";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  useCancelOpenOrder,
  useOpenOrderStatus,
} from "@/hooks/use-customer-api";
import { useOpenOrderUpdates } from "@/hooks/use-open-order-socket";
import {
  getConsumerOrderPresentation,
  getConsumerTrackingSteps,
} from "@/lib/consumer-order-presentation";
import {
  getOpenOrderSteps,
  openOrderStagePresentation,
  withOffersStep,
} from "@/lib/open-order-presentation";
import { OpenOrderOffers } from "./open-order-offers";
import { PayOpenOrder } from "./pay-open-order";

/** One open order: the normal order page, plus the shops' offers. */
export function ConsumerOpenOrderPage({ orderId }: { orderId: number }) {
  const { data, isLoading, error, refetch } = useOpenOrderStatus(
    orderId,
    3_000,
  );
  useOpenOrderUpdates(orderId, () => void refetch());

  if (isLoading) return <OrderDetailSkeleton />;
  if (!data) {
    if ((error as { code?: string } | null)?.code === "NOT_FOUND") notFound();
    return (
      <div className="space-y-4 py-10 text-center">
        <p role="alert" className="text-sm">
          This order could not be loaded. Please try again.
        </p>
        <Button onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }

  const { order, journey, stage, offerDeadline } = data;
  return (
    <OrderDetailView
      order={order}
      journey={journey}
      paymentReference={data.paymentReference}
      payment={
        data.canPay ? (
          <PayOpenOrder orderId={order.id} total={order.dueAmount} />
        ) : order.status === "pending" ? (
          <p className="text-sm text-muted-foreground">
            You can pay after the shop accepts your order.
          </p>
        ) : null
      }
      status={
        journey
          ? getConsumerOrderPresentation(order, journey)
          : openOrderStagePresentation[stage]
      }
      steps={
        journey
          ? withOffersStep(
              getConsumerTrackingSteps(order, journey),
              offerDeadline,
            )
          : getOpenOrderSteps({
              stage,
              createdAt: order.createdAt,
              offerDeadline,
              cancelledAt: order.cancelledAt,
            })
      }
      backHref="/account/open-orders"
      // The chosen shop is in Order information (client 2027-01-02).
      offers={journey ? null : <OpenOrderOffers data={data} />}
      reorder={data.reorder}
      actions={
        ["collecting_offers", "selecting_offer"].includes(stage) ? (
          <CancelRequest orderId={orderId} />
        ) : null
      }
    />
  );
}

function CancelRequest({ orderId }: { orderId: number }) {
  const cancel = useCancelOpenOrder();
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" className="h-11 w-full text-destructive">
          Cancel request
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this open order?</AlertDialogTitle>
          <AlertDialogDescription>
            The shops' offers will be closed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep request</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() =>
              cancel.mutate({ orderId }, { onSuccess: () => setOpen(false) })
            }
          >
            Cancel request
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
