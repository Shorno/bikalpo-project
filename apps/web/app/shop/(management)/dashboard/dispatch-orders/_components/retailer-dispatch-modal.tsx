"use client";

import { Check, CheckCircle2, Loader2, Store, Truck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  CylinderHandoffFields,
  calculateHandoffBalance,
} from "@/components/features/delivery/cylinder-handoff-fields";
import { nextConsumerInvoiceStep } from "@/components/features/fulfillment/consumer-order-status";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  useCancelIncomingInvoice,
  useCompleteIncomingInvoice,
  useConfigureIncomingOrderFulfillment,
  useCreateIncomingOrderInvoice,
  useVerifyIncomingSelfPickup,
} from "@/hooks/use-shop-owner-api";
import { cn } from "@/lib/utils";

type RetailDispatchOrder = {
  id: number;
  status: string;
  items: Array<{
    id: number;
    productName: string;
    expectedEmptyPackQty: number;
    exchangeCreditAmount: string;
  }>;
  invoice: {
    id: number;
    invoiceNumber: string;
    fulfillmentMode: string | null;
    deliveryStatus: string;
  } | null;
};

/** "next" = make the invoice, or complete it; "cancel" = Cancel Invoice. */
export type RetailInvoiceAction = "next" | "cancel";

type FormProps = {
  order: RetailDispatchOrder;
  action: RetailInvoiceAction;
  pickupAvailable: boolean;
  pickupLocation: { name: string | null; address: string } | null;
  onClose: () => void;
};

/**
 * Everything the retailer does to a consumer order's one invoice, opened from
 * the order (client 2026-12-21): create it for Delivery or Self Pickup, Order
 * Complete (with the pickup code for a pickup), and Cancel Invoice.
 */
export function RetailerDispatchModal({
  action,
  ...form
}: Omit<FormProps, "action"> & { action: RetailInvoiceAction | null }) {
  return (
    <Dialog
      open={action !== null}
      onOpenChange={(open) => !open && form.onClose()}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {/* Mounted with the dialog, so every opening starts clean. */}
        <DispatchForm action={action ?? "next"} {...form} />
      </DialogContent>
    </Dialog>
  );
}

function DispatchForm({
  order,
  action,
  pickupAvailable,
  pickupLocation,
  onClose,
}: FormProps) {
  const createInvoice = useCreateIncomingOrderInvoice();
  const configureInvoice = useConfigureIncomingOrderFulfillment();
  const verifyPickup = useVerifyIncomingSelfPickup();
  const completeInvoice = useCompleteIncomingInvoice();
  const cancelInvoice = useCancelIncomingInvoice();

  // Fixed when the dialog opens: the order refreshes behind it, and the form
  // must not change while it is being filled in or is closing.
  const [step] = useState(() =>
    action === "cancel"
      ? "cancel"
      : nextConsumerInvoiceStep(order.status, order.invoice),
  );
  const [invoice] = useState(order.invoice);
  const [exchangeLines] = useState(() =>
    order.items
      .filter((item) => item.expectedEmptyPackQty > 0)
      .map((item) => ({
        orderItemId: item.id,
        productName: item.productName,
        expectedEmptyPackQty: item.expectedEmptyPackQty,
        exchangeCreditAmount: Number(item.exchangeCreditAmount),
      })),
  );
  const [cancelReason, setCancelReason] = useState("");
  const [fulfillmentMode, setFulfillmentMode] = useState<
    "delivery" | "self_pickup"
  >("delivery");
  const [otp, setOtp] = useState("");
  const [acceptedById, setAcceptedById] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      exchangeLines.map((line) => [
        line.orderItemId,
        line.expectedEmptyPackQty,
      ]),
    ),
  );
  const [balancePaid, setBalancePaid] = useState(false);
  const [handoffPaymentMethod, setHandoffPaymentMethod] = useState("cash");
  const [handoffPaymentReference, setHandoffPaymentReference] = useState("");
  const handoffBalance = calculateHandoffBalance(exchangeLines, acceptedById);

  const isPending =
    createInvoice.isPending ||
    configureInvoice.isPending ||
    verifyPickup.isPending ||
    completeInvoice.isPending ||
    cancelInvoice.isPending;
  const choosing = step === "create" || step === "choose_mode";
  const handingOver = step === "pickup" || step === "complete";
  const pickupChosen = fulfillmentMode === "self_pickup";
  const invoiceName = invoice?.invoiceNumber ?? "invoice";

  const outcome = (message: string) => ({
    onSuccess: () => {
      toast.success(message);
      onClose();
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleSubmit = () => {
    if (step === "create") {
      createInvoice.mutate(
        { orderId: order.id, fulfillmentMode },
        outcome(pickupChosen ? "Pickup invoice created" : "Invoice created"),
      );
      return;
    }
    if (!invoice) return;
    if (step === "choose_mode") {
      configureInvoice.mutate(
        { invoiceId: invoice.id, fulfillmentMode },
        outcome(pickupChosen ? "Ready for pickup" : "Sent to delivery"),
      );
      return;
    }
    if (step === "cancel") {
      cancelInvoice.mutate(
        { invoiceId: invoice.id, reason: cancelReason.trim() },
        outcome(`${invoiceName} is cancelled and returned in full`),
      );
      return;
    }
    const handoff = {
      invoiceId: invoice.id,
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
    };
    if (step === "pickup") {
      verifyPickup.mutate(
        { ...handoff, otp },
        outcome(`${invoiceName} is picked up`),
      );
    } else {
      completeInvoice.mutate(handoff, outcome(`${invoiceName} is delivered`));
    }
  };

  const blocked =
    isPending ||
    step === null ||
    (choosing && pickupChosen && !pickupAvailable) ||
    (step === "cancel" && cancelReason.trim().length < 3) ||
    (step === "pickup" && otp.length !== 4) ||
    (handingOver && handoffBalance > 0 && !balancePaid);

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {step === "cancel"
            ? `Cancel ${invoiceName}?`
            : handingOver
              ? `Complete ${invoiceName}`
              : step === "choose_mode"
                ? "Choose delivery or pickup"
                : "Create invoice"}
        </DialogTitle>
        <DialogDescription>
          {step === "cancel"
            ? "The whole invoice is returned: its stock goes back to your shop, its amount comes off the consumer's due, and it shows under Sales → Returns."
            : step === "pickup"
              ? "Hand over the products first, then enter the consumer's pickup code. This records the payment and marks the order received."
              : step === "complete"
                ? "Hand it over yourself, without a delivery man. This records the payment and marks the order delivered and received."
                : "One invoice covers the whole order. Choose how the consumer will receive it."}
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
      ) : null}

      {step === "pickup" ? (
        <Input
          aria-label="Pickup code"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={otp}
          onChange={(event) =>
            setOtp(event.target.value.replace(/\D/g, "").slice(0, 4))
          }
          placeholder="4-digit pickup code"
          className="h-11 text-center text-lg tabular-nums"
        />
      ) : null}

      {handingOver ? (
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
      ) : null}

      {choosing ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <ModeOption
              selected={!pickupChosen}
              title="Delivery"
              description="Assign a delivery man in Delivery Management, or deliver it yourself."
              icon={Truck}
              onClick={() => setFulfillmentMode("delivery")}
            />
            <ModeOption
              selected={pickupChosen}
              disabled={!pickupAvailable}
              title="Self Pickup"
              description={
                pickupAvailable
                  ? "No delivery charge. The consumer shows a pickup code."
                  : "Add a shop address to enable pickup."
              }
              icon={Store}
              onClick={() => setFulfillmentMode("self_pickup")}
            />
          </div>
          {pickupChosen && pickupLocation ? (
            <p className="text-sm text-muted-foreground">
              Pickup from{" "}
              <span className="font-medium text-foreground">
                {pickupLocation.name || "your shop"}
              </span>
              , {pickupLocation.address}
            </p>
          ) : null}
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={isPending}
        >
          Close
        </Button>
        <Button
          type="button"
          variant={step === "cancel" ? "destructive" : "default"}
          onClick={handleSubmit}
          disabled={blocked}
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : handingOver ? (
            <CheckCircle2 className="size-4" />
          ) : null}
          {step === "cancel"
            ? "Cancel Invoice"
            : handingOver
              ? "Order Complete"
              : step === "choose_mode"
                ? pickupChosen
                  ? "Set Self Pickup"
                  : "Send to Delivery"
                : pickupChosen
                  ? "Create Pickup Invoice"
                  : "Create Delivery Invoice"}
        </Button>
      </DialogFooter>
    </>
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
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-lg border p-3 text-left transition-colors",
        selected ? "border-primary" : "hover:bg-muted/50",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        <Icon className="size-4" />
        {title}
        {selected ? <Check className="ml-auto size-4" /> : null}
      </span>
      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
        {description}
      </span>
    </button>
  );
}
