"use client";

import {
  Ban,
  CheckCircle2,
  Loader,
  Minus,
  PackageCheck,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  formatRetailerOrderItemQuantity,
  getRetailerOrderItemEffectiveQty,
} from "@/components/features/orders/retailer-order-fulfillment";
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
import { cn } from "@/lib/utils";

/** Receive and Cancel dialogs of a purchase order (moved from the old detail page). */

export type BatchDetails = {
  batchNo?: string;
  manufacturedCode?: string;
  manufactureDate?: string;
  expiryDate?: string;
};

export function ReceiveOrderDialog({
  open,
  onOpenChange,
  items,
  receivedItems,
  setReceivedItems,
  batchDetails,
  setBatchDetails,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: any[];
  receivedItems: Record<number, number>;
  setReceivedItems: React.Dispatch<
    React.SetStateAction<Record<number, number>>
  >;
  batchDetails: Record<number, BatchDetails>;
  setBatchDetails: React.Dispatch<
    React.SetStateAction<Record<number, BatchDetails>>
  >;
  pending: boolean;
  onConfirm: () => void;
}) {
  const setBatch = (itemId: number, field: keyof BatchDetails, value: string) =>
    setBatchDetails((current) => ({
      ...current,
      [itemId]: { ...current[itemId], [field]: value },
    }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4 text-blue-700" />
            Confirm receipt
          </DialogTitle>
          <DialogDescription>
            Verify each received quantity before completing this order.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[52vh] divide-y overflow-y-auto">
          {items.map((item) => {
            const expectedQuantity = getRetailerOrderItemEffectiveQty(item);
            const currentQuantity = receivedItems[item.id] ?? expectedQuantity;
            const matches = currentQuantity === expectedQuantity;

            return (
              <div key={item.id} className="px-5 py-3">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.productName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Expected:{" "}
                      {formatRetailerOrderItemQuantity(expectedQuantity, item)}
                    </p>
                  </div>
                  <label className="sr-only" htmlFor={`received-${item.id}`}>
                    Received quantity for {item.productName}
                  </label>
                  <Input
                    id={`received-${item.id}`}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    className={cn(
                      "h-9 w-20 text-center text-sm tabular-nums",
                      !matches &&
                        "border-amber-300 focus-visible:ring-amber-200",
                    )}
                    value={currentQuantity}
                    onChange={(event) => {
                      const value = event.target.value.replace(/[^0-9]/g, "");
                      setReceivedItems((current) => ({
                        ...current,
                        [item.id]: Number(value) || 0,
                      }));
                    }}
                  />
                  <CheckCircle2
                    className={cn(
                      "h-4 w-4 shrink-0",
                      matches ? "text-emerald-600" : "text-zinc-200",
                    )}
                    aria-hidden="true"
                  />
                </div>
                {item.product?.expiryEnabled ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ["batchNo", "Batch *", "text"],
                        ["manufacturedCode", "Manufactured", "text"],
                        ["manufactureDate", "Mfg. date", "date"],
                        ["expiryDate", "Expiry *", "date"],
                      ] as const
                    ).map(([field, label, type]) => (
                      <label
                        key={field}
                        className="space-y-1 text-xs text-muted-foreground"
                      >
                        <span>{label}</span>
                        <Input
                          type={type}
                          className="h-8 text-sm"
                          value={batchDetails[item.id]?.[field] ?? ""}
                          onChange={(event) =>
                            setBatch(item.id, field, event.target.value)
                          }
                        />
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        <DialogFooter className="border-t bg-zinc-50/70 px-5 py-4 sm:justify-between">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
            className="shadow-none"
          >
            Back
          </Button>
          <Button
            onClick={onConfirm}
            disabled={pending}
            className="bg-blue-700 text-white hover:bg-blue-800"
          >
            {pending ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <PackageCheck className="h-4 w-4" />
            )}
            Confirm receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Buyer edits a pending purchase order (client rules 2026-12-20, case 0):
 * change quantities or remove lines until the supplier accepts.
 */
export function EditPendingOrderDialog({
  open,
  onOpenChange,
  items,
  quantities,
  setQuantities,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: any[];
  quantities: Record<number, number>;
  setQuantities: (next: Record<number, number>) => void;
  pending: boolean;
  onConfirm: () => void;
}) {
  const kept = items.filter((item) => (quantities[item.id] ?? 0) > 0);
  const subtotal = items.reduce(
    (sum, item) =>
      sum + (quantities[item.id] ?? 0) * (Number(item.unitPrice) || 0),
    0,
  );
  const setQty = (id: number, value: number) =>
    setQuantities({
      ...quantities,
      [id]: Math.max(0, Math.min(100_000, Math.floor(value) || 0)),
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Edit order</DialogTitle>
          <DialogDescription className="sr-only">
            Change quantities or remove items.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y rounded-lg border">
          {items.map((item) => {
            const qty = quantities[item.id] ?? 0;
            const removed = qty === 0;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5",
                  removed && "opacity-50",
                )}
              >
                <p className="min-w-0 flex-1 truncate text-sm font-medium">
                  {item.productName}
                </p>
                <div className="flex items-center rounded-md border">
                  <button
                    type="button"
                    aria-label={`One less ${item.productName}`}
                    className="p-1.5 hover:bg-muted disabled:opacity-40"
                    disabled={qty === 0}
                    onClick={() => setQty(item.id, qty - 1)}
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <Input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    aria-label={`${item.productName} quantity`}
                    value={qty}
                    onChange={(event) =>
                      setQty(item.id, Number(event.target.value))
                    }
                    className="h-7 w-14 border-0 px-1 text-center tabular-nums shadow-none focus-visible:ring-0"
                  />
                  <button
                    type="button"
                    aria-label={`One more ${item.productName}`}
                    className="p-1.5 hover:bg-muted"
                    onClick={() => setQty(item.id, qty + 1)}
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 text-muted-foreground"
                  aria-label={`Remove ${item.productName}`}
                  disabled={removed}
                  onClick={() => setQty(item.id, 0)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-semibold tabular-nums">
            ৳{subtotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </span>
        </div>
        {kept.length === 0 && (
          <p className="text-xs text-amber-700">Keep at least one item.</p>
        )}
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Close
          </Button>
          <Button onClick={onConfirm} disabled={pending || kept.length === 0}>
            {pending ? <Loader className="h-4 w-4 animate-spin" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CancelOrderDialog({
  open,
  onOpenChange,
  orderNumber,
  accepted,
  invoiced,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
  /** The supplier has accepted the order (stock is reserved). */
  accepted: boolean;
  /** The supplier has already invoiced it (client rules case 3). */
  invoiced: boolean;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Ban className="h-4 w-4 text-red-700" />
            Cancel order
          </DialogTitle>
          <DialogDescription>
            {invoiced
              ? `Cancel ${orderNumber}? The supplier has already invoiced it, so the order and its invoice will show as Cancel Order.`
              : accepted
                ? `Cancel ${orderNumber}? The supplier has already accepted it, so it will show as Cancel Order and the reserved stock goes back to the supplier.`
                : `Cancel ${orderNumber}? The supplier has not accepted it yet.`}{" "}
            This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
            className="shadow-none"
          >
            Keep order
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            Cancel order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A wholesaler receives one delivered invoice (shipment) into its stock. */
export function ReceiveShipmentDialog({
  open,
  onOpenChange,
  invoiceNumber,
  items,
  receivedItems,
  setReceivedItems,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceNumber: string;
  items: { id: number; productName: string; quantity: number }[];
  receivedItems: Record<number, number>;
  setReceivedItems: React.Dispatch<
    React.SetStateAction<Record<number, number>>
  >;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="h-4 w-4 text-blue-700" />
            Receive {invoiceNumber}
          </DialogTitle>
          <DialogDescription>
            Confirm the quantities that arrived. They are added to your stock.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[52vh] divide-y overflow-y-auto">
          {items.map((item) => {
            const current = receivedItems[item.id] ?? item.quantity;
            return (
              <div key={item.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {item.productName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Shipped:{" "}
                    <span className="tabular-nums">{item.quantity}</span>
                  </p>
                </div>
                <label className="sr-only" htmlFor={`shipment-${item.id}`}>
                  Received quantity for {item.productName}
                </label>
                <Input
                  id={`shipment-${item.id}`}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  className={cn(
                    "h-9 w-20 text-center text-sm tabular-nums",
                    current !== item.quantity &&
                      "border-amber-300 focus-visible:ring-amber-200",
                  )}
                  value={current}
                  onChange={(event) => {
                    const value = event.target.value.replace(/[^0-9]/g, "");
                    setReceivedItems((previous) => ({
                      ...previous,
                      [item.id]: Number(value) || 0,
                    }));
                  }}
                />
              </div>
            );
          })}
        </div>
        <DialogFooter className="border-t bg-zinc-50/70 px-5 py-4 sm:justify-between">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
            className="shadow-none"
          >
            Back
          </Button>
          <Button onClick={onConfirm} disabled={pending}>
            {pending ? (
              <Loader className="h-4 w-4 animate-spin" />
            ) : (
              <PackageCheck className="h-4 w-4" />
            )}
            Confirm receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
