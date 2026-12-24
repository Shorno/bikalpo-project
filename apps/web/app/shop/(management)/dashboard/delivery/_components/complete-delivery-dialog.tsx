"use client";

import { useState } from "react";
import {
  CylinderHandoffFields,
  calculateHandoffBalance,
} from "@/components/features/delivery/cylinder-handoff-fields";
import { CompleteInvoiceDialog } from "@/components/features/orders/invoice-handover";
import type { DeliveryOrder } from "./delivery-labels";

/** What the consumer handed back and paid at the door, for an Exchange. */
export type DeliveryHandoff = {
  acceptedReturns: Array<{ orderItemId: number; quantity: number }>;
  handoffBalancePaid: boolean;
  handoffPaymentMethod?: string;
  handoffPaymentReference?: string;
};

/**
 * Order Complete, with the empty cylinders the consumer gives back. Mounted
 * per opening, so it starts from the full number of empties every time.
 */
export function CompleteDeliveryDialog({
  delivery,
  pending,
  onClose,
  onConfirm,
}: {
  delivery: DeliveryOrder;
  pending: boolean;
  onClose: () => void;
  onConfirm: (handoff: DeliveryHandoff) => void;
}) {
  const { empties, invoice, payment } = delivery;
  const pickup = invoice.fulfillmentMode === "self_pickup";
  const [accepted, setAccepted] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      empties.map((line) => [line.orderItemId, line.expectedEmptyPackQty]),
    ),
  );
  const [balancePaid, setBalancePaid] = useState(false);
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const balance = calculateHandoffBalance(empties, accepted);

  return (
    <CompleteInvoiceDialog
      invoiceNumber={invoice.invoiceNumber}
      description={
        <>
          {pickup
            ? "It will be marked picked up"
            : "It will be marked delivered without a delivery man"}{" "}
          and shows in Sales.
          {payment.due > 0
            ? ` ৳${payment.due.toLocaleString("en-IN")} stays due. Record the payment with Pay on the customer's page.`
            : ""}
        </>
      }
      pending={pending}
      blocked={balance > 0 && !balancePaid}
      onClose={onClose}
      onConfirm={() =>
        onConfirm({
          acceptedReturns: empties.map((line) => ({
            orderItemId: line.orderItemId,
            quantity: accepted[line.orderItemId] ?? 0,
          })),
          handoffBalancePaid: balancePaid,
          handoffPaymentMethod: balance > 0 ? method : undefined,
          handoffPaymentReference:
            balance > 0 && reference ? reference : undefined,
        })
      }
    >
      <CylinderHandoffFields
        lines={empties}
        acceptedById={accepted}
        onAcceptedChange={(orderItemId, quantity) =>
          setAccepted((current) => ({ ...current, [orderItemId]: quantity }))
        }
        balancePaid={balancePaid}
        onBalancePaidChange={setBalancePaid}
        paymentMethod={method}
        onPaymentMethodChange={setMethod}
        paymentReference={reference}
        onPaymentReferenceChange={setReference}
      />
    </CompleteInvoiceDialog>
  );
}
