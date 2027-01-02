"use client";

import { Loader2, ScanLine } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SellerScanDialog = dynamic(
  () =>
    import("@/components/checkout/seller-scan-dialog").then(
      (module) => module.SellerScanDialog,
    ),
  { ssr: false },
);

export type CheckoutSeller = {
  /** The seller the buyer picked; null while the order is an open order. */
  chosen: { name: string; code: string | null } | null;
  checking: boolean;
  error: string | null;
  onChoose: (sellerId: string) => void;
  onRemove: () => void;
};

/**
 * Type a Seller ID or scan its QR or barcode to order from that seller;
 * without one the order goes out as an open order (client 2027-01-02).
 */
export function SellerIdBox({ seller }: { seller: CheckoutSeller }) {
  const [input, setInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const { chosen, checking, error, onChoose, onRemove } = seller;

  if (chosen) {
    return (
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="text-muted-foreground">Seller</p>
          <p className="font-medium break-words">
            {chosen.name}
            {chosen.code ? ` (${chosen.code})` : ""}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRemove}>
          Remove
        </Button>
      </div>
    );
  }

  const choose = () => {
    if (input.trim()) onChoose(input.trim());
  };
  return (
    <div className="space-y-1.5">
      <Label htmlFor="checkout-seller">Seller ID</Label>
      <div className="flex gap-2">
        <Input
          id="checkout-seller"
          value={input}
          maxLength={300}
          autoComplete="off"
          placeholder="Type or scan ID"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "checkout-seller-error" : undefined}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            // Enter picks the seller; it must not place the order.
            if (event.key !== "Enter") return;
            event.preventDefault();
            choose();
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="shrink-0"
          aria-label="Scan a QR or barcode"
          onClick={() => setScanning(true)}
        >
          <ScanLine aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          disabled={checking || !input.trim()}
          onClick={choose}
        >
          {checking ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : null}
          Select
        </Button>
      </div>
      {error ? (
        <p
          id="checkout-seller-error"
          className="text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {scanning ? (
        <SellerScanDialog
          onClose={() => setScanning(false)}
          onScan={(text) => {
            setScanning(false);
            setInput(text);
            onChoose(text);
          }}
        />
      ) : null}
    </div>
  );
}
