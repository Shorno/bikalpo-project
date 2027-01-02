"use client";

import { AlertCircle, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { type ReactNode, useState } from "react";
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
import { cn } from "@/lib/utils";

/**
 * How an invoice is handed over: the wholesaler's Invoicing page and the
 * retailer's Delivery page share these parts, so both work the same way
 * (client 2026-12-23).
 */

/** "11:30 PM, 25-Jul-2026", as in the client's layout. */
export function formatInvoiceDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-US", { month: "short" });
  return `${time}, ${day}-${month}-${date.getFullYear()}`;
}

/** One line of the Info panel, in its left or right column. */
export function InfoRow({
  side,
  label,
  mono,
  children,
}: {
  side: "left" | "right";
  label: string;
  mono?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[8rem_1fr] gap-2",
        side === "left" ? "sm:col-start-1" : "sm:col-start-2",
      )}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 font-medium", mono && "tabular-nums")}>
        {children}
      </dd>
    </div>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "amber" | "emerald";
  children: ReactNode;
}) {
  const Icon = tone === "amber" ? AlertCircle : CheckCircle2;
  return (
    <section
      className={cn(
        "flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
        tone === "amber"
          ? "border-amber-200 bg-amber-50 text-amber-900"
          : "border-emerald-200 bg-emerald-50 text-emerald-900",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </section>
  );
}

/**
 * An invoice still out, with Order Complete and Cancel Invoice (client
 * 2026-12-18). A self pickup, and any invoice of a retailer (client
 * 2027-01-02), takes the customer's code first.
 */
export function InvoiceHandoverRow({
  invoiceNumber,
  detail,
  needsCode,
  code,
  onCodeChange,
  completing,
  disabled,
  waitsFor,
  onView,
  onComplete,
  onCancel,
  children,
}: {
  invoiceNumber: string;
  detail: ReactNode;
  needsCode: boolean;
  code: string;
  onCodeChange: (code: string) => void;
  completing: boolean;
  disabled: boolean;
  /** What must be done before it can be completed. */
  waitsFor?: string;
  onView: () => void;
  onComplete: () => void;
  onCancel: () => void;
  /** More actions, before Order Complete. */
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-sm">
        <button
          type="button"
          onClick={onView}
          className="font-medium tabular-nums hover:underline"
        >
          {invoiceNumber}
        </button>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {needsCode ? (
          <input
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={code}
            onChange={(event) =>
              onCodeChange(event.target.value.replace(/\D/g, "").slice(0, 4))
            }
            placeholder="0000"
            aria-label={`Customer's code for ${invoiceNumber}`}
            className="h-9 w-24 rounded-lg border bg-background px-2 text-center font-mono tracking-widest outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : null}
        <Button
          size="sm"
          className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
          disabled={disabled || !!waitsFor || (needsCode && code.length !== 4)}
          title={waitsFor}
          onClick={onComplete}
        >
          {completing ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CheckCircle2 className="size-4" />
          )}
          Order Complete
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
          disabled={disabled}
          onClick={onCancel}
        >
          <XCircle className="size-4" />
          Cancel Invoice
        </Button>
      </div>
    </li>
  );
}

/** Keeps the number it opened with while the dialog closes. */
function InvoiceQuestion({
  verb,
  invoiceNumber,
}: {
  verb: string;
  invoiceNumber: string | null | undefined;
}) {
  const [name] = useState(invoiceNumber);
  return (
    <DialogTitle>
      {verb} {name}?
    </DialogTitle>
  );
}

/** Asks before an invoice is completed; `children` is what else to fill in. */
export function CompleteInvoiceDialog({
  invoiceNumber,
  description,
  pending,
  blocked,
  onClose,
  onConfirm,
  children,
}: {
  /** The invoice being completed; the dialog is closed without one. */
  invoiceNumber: string | null | undefined;
  description: ReactNode;
  pending: boolean;
  blocked?: boolean;
  onClose: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open={!!invoiceNumber} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <InvoiceQuestion verb="Complete" invoiceNumber={invoiceNumber} />
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700"
            disabled={pending || blocked}
            onClick={onConfirm}
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            Order Complete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Cancel Invoice, with the reason it needs. */
export function CancelInvoiceDialog({
  invoiceNumber,
  description,
  pending,
  onClose,
  onConfirm,
}: {
  invoiceNumber: string | null | undefined;
  description: ReactNode;
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  return (
    <Dialog open={!!invoiceNumber} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <InvoiceQuestion verb="Cancel" invoiceNumber={invoiceNumber} />
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* Mounted with the dialog, so every opening starts empty. */}
        <CancelReason
          pending={pending}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  );
}

function CancelReason({
  pending,
  onClose,
  onConfirm,
}: {
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <>
      <Textarea
        value={reason}
        maxLength={500}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Reason, e.g. the customer didn't take the order"
        aria-label="Reason"
        className="min-h-20"
      />
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Back
        </Button>
        <Button
          variant="destructive"
          disabled={pending || reason.trim().length < 3}
          onClick={() => onConfirm(reason.trim())}
        >
          {pending ? <Loader2 className="size-4 animate-spin" /> : null}
          Cancel Invoice
        </Button>
      </DialogFooter>
    </>
  );
}
