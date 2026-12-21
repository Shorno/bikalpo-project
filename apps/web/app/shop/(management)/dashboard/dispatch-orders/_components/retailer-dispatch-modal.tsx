"use client";

import { useMutation } from "@tanstack/react-query";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CylinderHandoffFields,
  calculateHandoffBalance,
} from "@/components/features/delivery/cylinder-handoff-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  useConfigureIncomingOrderFulfillment,
  useCreateIncomingOrderInvoice,
  useVerifyIncomingSelfPickup,
} from "@/hooks/use-shop-owner-api";
import { orpc } from "@/utils/orpc";

type RetailDispatchOrder = {
  id: number;
  status: string;
  items: Array<{
    id: number;
    productName: string;
    expectedEmptyPackQty: number;
    exchangeCreditAmount: string;
  }>;
  invoice?: {
    id: number;
    invoiceNumber: string;
    fulfillmentMode: string | null;
    deliveryStatus: string;
  } | null;
};

export function RetailerDispatchModal({
  order,
  open,
  pickupAvailable,
  pickupLocation,
  onOpenChange,
  onSuccess,
}: {
  order: RetailDispatchOrder | null;
  open: boolean;
  pickupAvailable: boolean;
  pickupLocation: {
    name: string | null;
    address: string;
    phone: string | null;
  } | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const createInvoice = useCreateIncomingOrderInvoice();
  const configureInvoice = useConfigureIncomingOrderFulfillment();
  const verifyPickup = useVerifyIncomingSelfPickup();
  // The owner's own Order Complete / Cancel Invoice, no rider (client 2026-12-18).
  const completeInvoice = useMutation({
    mutationFn: (
      input: Parameters<typeof orpc.shopOwner.completeIncomingInvoice.call>[0],
    ) => orpc.shopOwner.completeIncomingInvoice.call(input),
  });
  const cancelInvoice = useMutation({
    mutationFn: (input: { invoiceId: number; reason: string }) =>
      orpc.shopOwner.cancelIncomingInvoice.call(input),
  });
  const [cancelReason, setCancelReason] = useState("");
  const [fulfillmentMode, setFulfillmentMode] = useState<
    "delivery" | "self_pickup"
  >("delivery");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"select" | "verify" | "complete" | "cancel">(
    "select",
  );
  const [acceptedById, setAcceptedById] = useState<Record<number, number>>({});
  const [balancePaid, setBalancePaid] = useState(false);
  const [handoffPaymentMethod, setHandoffPaymentMethod] = useState("cash");
  const [handoffPaymentReference, setHandoffPaymentReference] = useState("");
  const exchangeLines = useMemo(
    () =>
      (order?.items ?? []).flatMap((item) =>
        item.expectedEmptyPackQty > 0
          ? [
              {
                orderItemId: item.id,
                productName: item.productName,
                expectedEmptyPackQty: item.expectedEmptyPackQty,
                exchangeCreditAmount: Number(item.exchangeCreditAmount),
              },
            ]
          : [],
      ),
    [order?.items],
  );
  const handoffBalance = useMemo(
    () => calculateHandoffBalance(exchangeLines, acceptedById),
    [acceptedById, exchangeLines],
  );

  const isPending =
    createInvoice.isPending ||
    configureInvoice.isPending ||
    verifyPickup.isPending ||
    completeInvoice.isPending ||
    cancelInvoice.isPending;
  // An invoice not yet handed over or returned: the owner can complete or
  // cancel it himself.
  const openInvoice =
    !!order?.invoice &&
    !["delivered", "returned"].includes(order.invoice.deliveryStatus);
  const isExistingPickup =
    openInvoice && order?.invoice?.fulfillmentMode === "self_pickup";
  const deliveryLocked =
    order?.invoice?.fulfillmentMode === "internal_delivery" ||
    order?.invoice?.fulfillmentMode === "delivery";
  const isExistingDelivery = openInvoice && deliveryLocked;
  const isConfigure =
    order?.status === "invoiced" &&
    !!order.invoice &&
    !order.invoice.fulfillmentMode;

  useEffect(() => {
    if (!open || !order) return;
    setFulfillmentMode(
      order.invoice?.fulfillmentMode === "self_pickup"
        ? "self_pickup"
        : "delivery",
    );
    setOtp("");
    setAcceptedById(
      Object.fromEntries(
        (order.items ?? [])
          .filter((item) => item.expectedEmptyPackQty > 0)
          .map((item) => [item.id, item.expectedEmptyPackQty]),
      ),
    );
    setBalancePaid(false);
    setHandoffPaymentMethod("cash");
    setHandoffPaymentReference("");
    setCancelReason("");
    setStep(
      isExistingPickup ? "verify" : isExistingDelivery ? "complete" : "select",
    );
  }, [open, order, isExistingPickup, isExistingDelivery]);

  const handoffInput = () => ({
    acceptedReturns: exchangeLines.map((line) => ({
      orderItemId: line.orderItemId,
      quantity: acceptedById[line.orderItemId] ?? 0,
    })),
    handoffBalancePaid: balancePaid,
    handoffPaymentMethod: handoffBalance > 0 ? handoffPaymentMethod : undefined,
    handoffPaymentReference:
      handoffBalance > 0 && handoffPaymentReference
        ? handoffPaymentReference
        : undefined,
  });
  const done = (message: string) => {
    toast.success(message);
    onSuccess();
    onOpenChange(false);
  };

  const handleSubmit = () => {
    if (!order) return;
    if (step === "cancel") {
      if (!order.invoice || cancelReason.trim().length < 3) return;
      cancelInvoice.mutate(
        { invoiceId: order.invoice.id, reason: cancelReason.trim() },
        {
          onSuccess: (result) => done(result.message),
          onError: (error) => toast.error(error.message),
        },
      );
      return;
    }
    if (step === "complete") {
      if (!order.invoice) return;
      completeInvoice.mutate(
        { invoiceId: order.invoice.id, ...handoffInput() },
        {
          onSuccess: (result) => done(result.message),
          onError: (error) => toast.error(error.message),
        },
      );
      return;
    }
    if (step === "verify") {
      if (!order.invoice || otp.length !== 4) {
        toast.error("Enter the consumer's 4-digit pickup OTP");
        return;
      }
      verifyPickup.mutate(
        {
          invoiceId: order.invoice.id,
          otp,
          acceptedReturns: exchangeLines.map((line) => ({
            orderItemId: line.orderItemId,
            quantity: acceptedById[line.orderItemId] ?? 0,
          })),
          handoffBalancePaid: balancePaid,
          handoffPaymentMethod:
            handoffBalance > 0 ? handoffPaymentMethod : undefined,
          handoffPaymentReference:
            handoffBalance > 0 && handoffPaymentReference
              ? handoffPaymentReference
              : undefined,
        },
        {
          onSuccess: () => {
            toast.success("Self pickup completed and payment recorded");
            onSuccess();
            onOpenChange(false);
          },
          onError: (error) => toast.error(error.message),
        },
      );
      return;
    }

    if (fulfillmentMode === "self_pickup" && !pickupAvailable) {
      toast.error("Add a shop address before offering self pickup");
      return;
    }
    if (deliveryLocked) {
      onOpenChange(false);
      return;
    }

    const input = {
      fulfillmentMode,
      ...(isConfigure && order.invoice
        ? { invoiceId: order.invoice.id }
        : { orderId: order.id }),
    };
    const mutation = isConfigure ? configureInvoice : createInvoice;
    mutation.mutate(input as never, {
      onSuccess: (result) => {
        if (fulfillmentMode === "self_pickup") {
          toast.success("Pickup invoice is ready");
          setStep("verify");
        } else {
          toast.success("Full delivery invoice created");
          onSuccess();
          onOpenChange(false);
        }
        return result;
      },
      onError: (error) => toast.error(error.message),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === "verify"
              ? "Complete self pickup"
              : step === "complete"
                ? `Complete ${order?.invoice?.invoiceNumber ?? "order"}`
                : step === "cancel"
                  ? `Cancel ${order?.invoice?.invoiceNumber ?? "order"}?`
                  : "Dispatch order"}
          </DialogTitle>
          <DialogDescription>
            {step === "verify"
              ? "Ask the consumer to show the Pickup OTP only after the products are physically handed over."
              : step === "complete"
                ? "Hand it over yourself, without a delivery man. This records the payment and marks the order delivered and received."
                : step === "cancel"
                  ? "The whole invoice is returned: its stock goes back to your shop, its amount comes off the consumer's due, and it shows under Sales → Returns."
                  : "Create one full invoice and choose how the consumer will receive it."}
          </DialogDescription>
        </DialogHeader>

        {step === "cancel" ? (
          <Textarea
            value={cancelReason}
            maxLength={500}
            onChange={(event) => setCancelReason(event.target.value)}
            placeholder="Reason, e.g. the consumer didn't take the order"
            aria-label="Reason"
            className="min-h-20"
          />
        ) : step === "complete" ? (
          <CylinderHandoffFields
            acceptedById={acceptedById}
            balancePaid={balancePaid}
            lines={exchangeLines}
            onAcceptedChange={(orderItemId, quantity) =>
              setAcceptedById((current) => ({
                ...current,
                [orderItemId]: quantity,
              }))
            }
            onBalancePaidChange={setBalancePaid}
            onPaymentMethodChange={setHandoffPaymentMethod}
            onPaymentReferenceChange={setHandoffPaymentReference}
            paymentMethod={handoffPaymentMethod}
            paymentReference={handoffPaymentReference}
          />
        ) : step === "verify" ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-start gap-3">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Verify Pickup OTP</p>
                  <p className="mt-1 text-amber-900/80">
                    This records the counter payment and marks the consumer
                    order delivered and received.
                  </p>
                </div>
              </div>
            </div>
            <input
              aria-label="Pickup OTP"
              inputMode="numeric"
              maxLength={4}
              value={otp}
              onChange={(event) =>
                setOtp(event.target.value.replace(/\D/g, "").slice(0, 4))
              }
              placeholder="0000"
              className="h-12 w-full rounded-lg border bg-background text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
            />
            <CylinderHandoffFields
              acceptedById={acceptedById}
              balancePaid={balancePaid}
              lines={exchangeLines}
              onAcceptedChange={(orderItemId, quantity) =>
                setAcceptedById((current) => ({
                  ...current,
                  [orderItemId]: quantity,
                }))
              }
              onBalancePaidChange={setBalancePaid}
              onPaymentMethodChange={setHandoffPaymentMethod}
              onPaymentReferenceChange={setHandoffPaymentReference}
              paymentMethod={handoffPaymentMethod}
              paymentReference={handoffPaymentReference}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Fulfillment mode
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <ModeOption
                selected={fulfillmentMode === "delivery"}
                title="Delivery"
                description="Send the invoice to Delivery Management."
                icon={Truck}
                onClick={() => setFulfillmentMode("delivery")}
              />
              <ModeOption
                selected={fulfillmentMode === "self_pickup"}
                disabled={!pickupAvailable || deliveryLocked}
                title="Self Pickup"
                description={
                  deliveryLocked
                    ? "This invoice is already committed to delivery."
                    : pickupAvailable
                      ? "No delivery charge. Verify OTP at handover."
                      : "Add a shop address to enable pickup."
                }
                icon={Store}
                onClick={() => setFulfillmentMode("self_pickup")}
              />
            </div>
            {fulfillmentMode === "self_pickup" && pickupLocation && (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-medium">
                  {pickupLocation.name || "Retailer shop"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {pickupLocation.address}
                </p>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {openInvoice && step !== "cancel" ? (
            <Button
              type="button"
              variant="outline"
              className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              onClick={() => setStep("cancel")}
              disabled={isPending}
            >
              <XCircle className="mr-2 h-4 w-4" />
              Cancel Invoice
            </Button>
          ) : (
            <span className="hidden sm:block" />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                step === "cancel"
                  ? setStep(
                      isExistingPickup
                        ? "verify"
                        : isExistingDelivery
                          ? "complete"
                          : "select",
                    )
                  : onOpenChange(false)
              }
              disabled={isPending}
            >
              {step === "cancel" ? "Back" : "Close"}
            </Button>
            <Button
              type="button"
              variant={step === "cancel" ? "destructive" : "default"}
              onClick={handleSubmit}
              disabled={
                isPending ||
                (step === "cancel" && cancelReason.trim().length < 3) ||
                (step === "complete" && handoffBalance > 0 && !balancePaid) ||
                (step === "verify" &&
                  (otp.length !== 4 || (handoffBalance > 0 && !balancePaid)))
              }
            >
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : step === "verify" || step === "complete" ? (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              ) : null}
              {step === "cancel"
                ? "Cancel Invoice"
                : step === "verify" || step === "complete"
                  ? "Order Complete"
                  : deliveryLocked
                    ? "Close"
                    : isConfigure
                      ? fulfillmentMode === "self_pickup"
                        ? "Set Self Pickup"
                        : "Send to Delivery"
                      : fulfillmentMode === "self_pickup"
                        ? "Create Pickup Invoice"
                        : "Create Delivery Invoice"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ModeOption({
  selected,
  disabled,
  title,
  description,
  icon: Icon,
  onClick,
}: {
  selected: boolean;
  disabled?: boolean;
  title: string;
  description: string;
  icon: typeof Truck;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-lg border p-3 text-left transition-colors ${
        selected
          ? "border-primary bg-primary/5 ring-1 ring-primary/30"
          : "hover:bg-muted/50"
      } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
    >
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4" />
        <span className="font-medium">{title}</span>
        {selected && <Badge className="ml-auto">Selected</Badge>}
      </div>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">
        {description}
      </p>
    </button>
  );
}
