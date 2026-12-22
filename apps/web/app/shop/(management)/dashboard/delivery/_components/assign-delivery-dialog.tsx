"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAssignDeliveryOrder } from "@/hooks/use-shop-owner-api";
import { cn } from "@/lib/utils";
import type { DeliveryOrder } from "./delivery-labels";

type AssignProps = { delivery: DeliveryOrder; onClose: () => void };

/** Gives the order to one of the shop's delivery men. */
export function AssignDeliveryDialog({
  open,
  ...form
}: AssignProps & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && form.onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        {/* Mounted with the dialog, so every opening starts clean. */}
        <AssignForm {...form} />
      </DialogContent>
    </Dialog>
  );
}

function AssignForm({ delivery, onClose }: AssignProps) {
  const assign = useAssignDeliveryOrder();
  const { invoice, deliveryman, deliverymen } = delivery;
  const current = invoice.status === "assigned" ? deliveryman?.id : undefined;
  const [picked, setPicked] = useState(
    () =>
      current ??
      (deliverymen.length === 1 && !deliverymen[0].onTrip
        ? deliverymen[0].id
        : ""),
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {current ? "Change delivery man" : "Assign delivery"}
        </DialogTitle>
        <DialogDescription>
          {delivery.order.orderNumber} shows in the delivery man's app. Orders
          assigned before the trip starts go out together.
        </DialogDescription>
      </DialogHeader>

      {deliverymen.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          You have no delivery man yet.{" "}
          <Link
            href="/dashboard/delivery-team"
            className="font-medium text-foreground underline"
          >
            Add one in Delivery Team
          </Link>
          , or deliver it yourself and press Order Complete.
        </p>
      ) : (
        <RadioGroup
          value={picked}
          onValueChange={setPicked}
          aria-label="Delivery man"
        >
          {deliverymen.map((person) => (
            <Label
              key={person.id}
              htmlFor={`delivery-man-${person.id}`}
              className={cn(
                "flex items-center gap-3 rounded-lg border p-3 font-normal",
                person.onTrip
                  ? "cursor-not-allowed opacity-50"
                  : "cursor-pointer has-data-checked:border-primary",
              )}
            >
              <RadioGroupItem
                id={`delivery-man-${person.id}`}
                value={person.id}
                disabled={person.onTrip}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {person.name}
                </span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {person.phone ?? "No phone number"}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {person.onTrip
                  ? "Out on delivery"
                  : person.waitingOrders > 0
                    ? `${person.waitingOrders} waiting`
                    : "Free"}
              </span>
            </Label>
          ))}
        </RadioGroup>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Back
        </Button>
        {deliverymen.length > 0 ? (
          <Button
            disabled={!picked || picked === current || assign.isPending}
            onClick={() =>
              assign.mutate(
                { invoiceId: invoice.id, deliverymanId: picked },
                {
                  onSuccess: (result) => {
                    toast.success(result.message);
                    onClose();
                  },
                  onError: (error) => {
                    toast.error(error.message);
                  },
                },
              )
            }
          >
            {assign.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : null}
            Assign
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
