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
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  formatRetailerOrderItemQuantity,
  getRetailerOrderItemEffectiveQty,
} from "@/components/features/orders/retailer-order-fulfillment";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { orpc } from "@/utils/orpc";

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

export type PendingOrderInfo = {
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingArea?: string;
  customerNote?: string;
};

export type PendingOrderAddition = {
  variantId: number;
  quantity: number;
  cylinderSaleMode: "new" | "exchange";
};

type AddedLine = PendingOrderAddition & {
  key: string;
  productName: string;
  size: string;
  price: number;
  exchangeCredit: number;
  exchangeEnabled: boolean;
};

function takaText(value: number) {
  return `৳${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** − qty + stepper used by every line of the Edit dialog. */
function QtyStepper({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  onChange: (value: number) => void;
}) {
  const set = (next: number) =>
    onChange(Math.max(min, Math.min(100_000, Math.floor(next) || 0)));
  return (
    <div className="flex items-center rounded-md border">
      <button
        type="button"
        aria-label={`One less ${label}`}
        className="p-1.5 hover:bg-muted disabled:opacity-40"
        disabled={value <= min}
        onClick={() => set(value - 1)}
      >
        <Minus className="size-3.5" />
      </button>
      <Input
        type="number"
        min={min}
        inputMode="numeric"
        aria-label={`${label} quantity`}
        value={value}
        onChange={(event) => set(Number(event.target.value))}
        className="h-7 w-14 border-0 px-1 text-center tabular-nums shadow-none focus-visible:ring-0"
      />
      <button
        type="button"
        aria-label={`One more ${label}`}
        className="p-1.5 hover:bg-muted"
        onClick={() => set(value + 1)}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

/**
 * Buyer edits a pending purchase order (client rules 2026-12-20, case 0):
 * change quantities, remove lines, add the supplier's products and update
 * the order info until the supplier accepts.
 */
export function EditPendingOrderDialog({
  open,
  onOpenChange,
  orderId,
  items,
  quantities,
  setQuantities,
  info: initialInfo,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: number;
  items: any[];
  quantities: Record<number, number>;
  setQuantities: (next: Record<number, number>) => void;
  info: PendingOrderInfo;
  pending: boolean;
  onConfirm: (extra: {
    addItems: PendingOrderAddition[];
    info: PendingOrderInfo;
  }) => void;
}) {
  const [added, setAdded] = useState<AddedLine[]>([]);
  const [info, setInfo] = useState<PendingOrderInfo>(initialInfo);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Start fresh each time the dialog opens (not on every parent render).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setAdded([]);
      setInfo(initialInfo);
    }
    wasOpen.current = open;
  }, [open, initialInfo]);

  const products = useQuery({
    ...orpc.shopOwner.getPendingOrderProducts.queryOptions({
      input: { orderId },
    }),
    enabled: open,
  });

  const kept = items.filter((item) => (quantities[item.id] ?? 0) > 0);
  const subtotal =
    items.reduce(
      (sum, item) =>
        sum + (quantities[item.id] ?? 0) * (Number(item.unitPrice) || 0),
      0,
    ) +
    added.reduce(
      (sum, line) =>
        sum +
        line.quantity *
          Math.max(
            0,
            line.price -
              (line.cylinderSaleMode === "exchange" ? line.exchangeCredit : 0),
          ),
      0,
    );
  const setQty = (id: number, value: number) =>
    setQuantities({ ...quantities, [id]: value });
  const infoValid =
    info.shippingName.trim() &&
    info.shippingPhone.trim() &&
    info.shippingAddress.trim() &&
    info.shippingCity.trim();
  const setField =
    (field: keyof PendingOrderInfo) =>
    (event: { target: { value: string } }) =>
      setInfo((prev) => ({ ...prev, [field]: event.target.value }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base">Edit order</DialogTitle>
          <DialogDescription className="sr-only">
            Change products, quantities and order info.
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
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {item.productName}
                  </p>
                  {item.variantSize || item.productSize ? (
                    <p className="truncate text-xs text-muted-foreground">
                      {item.variantSize || item.productSize}
                    </p>
                  ) : null}
                </div>
                <QtyStepper
                  label={item.productName}
                  value={qty}
                  min={0}
                  onChange={(value) => setQty(item.id, value)}
                />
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
          {added.map((line) => (
            <div key={line.key} className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {line.productName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[line.size, "Added"].filter(Boolean).join(" · ")}
                </p>
              </div>
              {line.exchangeEnabled ? (
                <select
                  aria-label={`${line.productName} type`}
                  className="h-8 rounded-md border bg-background px-1.5 text-xs"
                  value={line.cylinderSaleMode}
                  onChange={(event) =>
                    setAdded((prev) =>
                      prev.map((row) =>
                        row.key === line.key
                          ? {
                              ...row,
                              cylinderSaleMode: event.target.value as
                                | "new"
                                | "exchange",
                            }
                          : row,
                      ),
                    )
                  }
                >
                  <option value="new">New</option>
                  <option value="exchange">Exchange</option>
                </select>
              ) : null}
              <QtyStepper
                label={line.productName}
                value={line.quantity}
                min={1}
                onChange={(value) =>
                  setAdded((prev) =>
                    prev.map((row) =>
                      row.key === line.key ? { ...row, quantity: value } : row,
                    ),
                  )
                }
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8 text-muted-foreground"
                aria-label={`Remove ${line.productName}`}
                onClick={() =>
                  setAdded((prev) => prev.filter((row) => row.key !== line.key))
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>

        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" className="w-full gap-1.5">
              <Plus className="size-4" />
              Add product
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-(--radix-popover-trigger-width) p-0"
            align="start"
          >
            <Command
              filter={(text, search) =>
                text.toLowerCase().includes(search.trim().toLowerCase())
                  ? 1
                  : 0
              }
            >
              <CommandInput placeholder="Search name or Product ID" />
              <CommandList>
                <CommandEmpty>
                  {products.isLoading ? "Loading…" : "No products found."}
                </CommandEmpty>
                <CommandGroup>
                  {(products.data ?? []).map((product) => (
                    <CommandItem
                      key={product.variantId}
                      value={`${product.productName} ${product.size} ${product.productCode ?? ""} ${product.variantId}`}
                      onSelect={() => {
                        setAdded((prev) => [
                          ...prev,
                          {
                            key: `${product.variantId}-${Date.now()}`,
                            variantId: product.variantId,
                            quantity: 1,
                            cylinderSaleMode: "new",
                            productName: product.productName,
                            size: product.size,
                            price: product.price,
                            exchangeCredit: product.exchangeCredit,
                            exchangeEnabled: product.exchangeEnabled,
                          },
                        ]);
                        setPickerOpen(false);
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {product.productName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {[product.size, product.productCode]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <span className="shrink-0 tabular-nums">
                        {takaText(product.price)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        <div className="space-y-3">
          <p className="text-sm font-semibold">Order info</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-ship-name">Name</Label>
              <Input
                id="edit-ship-name"
                value={info.shippingName}
                onChange={setField("shippingName")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ship-phone">Phone</Label>
              <Input
                id="edit-ship-phone"
                inputMode="tel"
                value={info.shippingPhone}
                onChange={setField("shippingPhone")}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-ship-address">Address</Label>
              <Input
                id="edit-ship-address"
                value={info.shippingAddress}
                onChange={setField("shippingAddress")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ship-city">City</Label>
              <Input
                id="edit-ship-city"
                value={info.shippingCity}
                onChange={setField("shippingCity")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-ship-area">Area</Label>
              <Input
                id="edit-ship-area"
                value={info.shippingArea ?? ""}
                onChange={setField("shippingArea")}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-note">Note</Label>
              <Textarea
                id="edit-note"
                rows={2}
                value={info.customerNote ?? ""}
                onChange={setField("customerNote")}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-semibold tabular-nums">
            {takaText(subtotal)}
          </span>
        </div>
        {kept.length === 0 && added.length === 0 && (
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
          <Button
            onClick={() =>
              onConfirm({
                addItems: added.map(
                  ({ variantId, quantity, cylinderSaleMode }) => ({
                    variantId,
                    quantity,
                    cylinderSaleMode,
                  }),
                ),
                info: {
                  shippingName: info.shippingName.trim(),
                  shippingPhone: info.shippingPhone.trim(),
                  shippingAddress: info.shippingAddress.trim(),
                  shippingCity: info.shippingCity.trim(),
                  shippingArea: info.shippingArea?.trim() || undefined,
                  customerNote: info.customerNote?.trim() || undefined,
                },
              })
            }
            disabled={
              pending ||
              !infoValid ||
              (kept.length === 0 && added.length === 0)
            }
          >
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
