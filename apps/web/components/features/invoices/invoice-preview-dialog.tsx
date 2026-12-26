"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, ImageDown, Loader2, Printer } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { createReceiptPdf } from "@/lib/receipt-pdf";
import {
  downloadBlob,
  printWarehousePosInvoice,
} from "@/lib/warehouse-pos-invoice";
import { orpc } from "@/utils/orpc";
import {
  INVOICE_PAGE_WIDTH,
  InvoiceDocument,
  type InvoiceDocumentData,
} from "./invoice-document";

type Busy = "pdf" | "image" | "print" | null;

/**
 * Opens one invoice as a picture of the printed receipt (client review
 * 2026-12-12), with Download PDF, Download Image and Print. Used by the
 * retailer, the wholesaler and admin alike. The 2026-12-17 meeting: no
 * invoice number in the title (it is on the invoice), and the whole
 * invoice fits the dialog with no scrolling.
 */
export function InvoicePreviewDialog({
  invoiceId,
  posSaleId = null,
  manualPurchaseId = null,
  switcher = null,
  action = null,
  onClose,
}: {
  invoiceId: number | null;
  /** A POS sale's receipt, shown in the same layout (customer detail). */
  posSaleId?: number | null;
  /** A manual purchase's bill, from supplier Payment History (2026-12-14). */
  manualPurchaseId?: number | null;
  /** Shown under the title, e.g. to pick one of several invoices. */
  switcher?: ReactNode;
  /** A button of the page's own, above the others on a phone. */
  action?: ReactNode;
  onClose: () => void;
}) {
  const open =
    invoiceId !== null || posSaleId !== null || manualPurchaseId !== null;
  const isBill = invoiceId === null && manualPurchaseId !== null;
  const invoice = useQuery({
    queryKey: ["invoiceDocument", invoiceId, posSaleId, manualPurchaseId],
    queryFn: () =>
      invoiceId !== null
        ? orpc.invoiceDocument.get.call({ invoiceId })
        : posSaleId !== null
          ? orpc.invoiceDocument.getPosSale.call({ saleId: posSaleId })
          : orpc.invoiceDocument.getManualPurchase.call({
              purchaseId: manualPurchaseId!,
            }),
    enabled: open,
    retry: false,
  });
  // While the dialog fades out, keep showing what was open rather than an
  // empty "could not be loaded" state.
  const shown = useRef<{ data: InvoiceDocumentData; isBill: boolean } | null>(
    null,
  );
  if (open && invoice.data) shown.current = { data: invoice.data, isBill };
  const showBill = open ? isBill : (shown.current?.isBill ?? false);
  const heading = showBill ? "PURCHASE BILL" : undefined;
  const label = showBill ? "Bill" : "Invoice";
  const [busy, setBusy] = useState<Busy>(null);
  // An unscaled copy, off screen, is what the PDF and image are made from.
  const captureRef = useRef<HTMLDivElement>(null);
  const data = open ? invoice.data : shown.current?.data;
  const fileName = data?.invoiceNumber ?? "invoice";

  const run = async (kind: Exclude<Busy, null>) => {
    const element = captureRef.current;
    if (!element) return;
    setBusy(kind);
    try {
      if (kind === "image") {
        const { default: html2canvas } = await import("html2canvas-pro");
        const canvas = await html2canvas(element, {
          backgroundColor: "#ffffff",
          logging: false,
          scale: 2,
        });
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"),
        );
        if (!blob) throw new Error("The image could not be made");
        downloadBlob(blob, `${fileName}.png`);
      } else {
        const pdf = await createReceiptPdf(element);
        if (kind === "pdf") downloadBlob(pdf, `${fileName}.pdf`);
        else printWarehousePosInvoice(pdf);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The invoice could not be made",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex h-[92dvh] w-[calc(100vw-1.5rem)] flex-col gap-3 p-3 sm:max-w-[560px] sm:p-5">
        <DialogHeader className="pr-8">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription className="sr-only">
            Preview of the printed invoice with download and print options.
          </DialogDescription>
        </DialogHeader>
        {switcher}

        <div className="min-h-0 flex-1 overflow-hidden rounded-lg bg-muted/60 p-2 sm:p-4">
          {open && invoice.isLoading ? (
            <Skeleton className="mx-auto h-full w-full max-w-[380px]" />
          ) : (open && invoice.isError) || !data ? (
            <p className="p-10 text-center text-sm text-muted-foreground">
              This {label.toLowerCase()} could not be loaded.
            </p>
          ) : (
            <ScaledPage>
              <InvoiceDocument invoice={data} heading={heading} />
            </ScaledPage>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 sm:flex sm:justify-end">
          {action ? (
            <div className="col-span-3 grid sm:mr-auto">{action}</div>
          ) : null}
          <Button
            variant="outline"
            disabled={!data || busy !== null}
            onClick={() => run("image")}
          >
            {busy === "image" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImageDown className="size-4" />
            )}
            Image
          </Button>
          <Button
            variant="outline"
            disabled={!data || busy !== null}
            onClick={() => run("print")}
          >
            {busy === "print" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Printer className="size-4" />
            )}
            Print
          </Button>
          <Button disabled={!data || busy !== null} onClick={() => run("pdf")}>
            {busy === "pdf" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            PDF
          </Button>
        </div>

        {data ? (
          <OffscreenCopy
            captureRef={captureRef}
            invoice={data}
            heading={heading}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Receipts are small; a short one may grow up to this much to be read. */
const MAX_SCALE = 1.25;

/**
 * Fits the whole receipt in the dialog, by width and by height, so it reads
 * like a picture with no scrollbar (2026-12-17 meeting).
 */
function ScaledPage({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const width = outer.current.clientWidth;
      const height = outer.current.clientHeight;
      const pageHeight = inner.current.offsetHeight || 1;
      const scale = Math.min(
        MAX_SCALE,
        width / INVOICE_PAGE_WIDTH,
        height / pageHeight,
      );
      setFit({ scale, left: (width - INVOICE_PAGE_WIDTH * scale) / 2 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={outer} className="relative h-full w-full overflow-hidden">
      <div
        ref={inner}
        className="absolute top-0 origin-top-left shadow-md"
        style={{
          width: INVOICE_PAGE_WIDTH,
          left: fit?.left ?? 0,
          transform: `scale(${fit?.scale ?? 1})`,
          visibility: fit ? "visible" : "hidden",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Rendered into <body>, outside the dialog's transforms and clipping. */
function OffscreenCopy({
  captureRef,
  invoice,
  heading,
}: {
  captureRef: RefObject<HTMLDivElement | null>;
  invoice: InvoiceDocumentData;
  heading?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div
      aria-hidden
      style={{
        position: "fixed",
        left: -10_000,
        top: 0,
        pointerEvents: "none",
      }}
    >
      <InvoiceDocument ref={captureRef} invoice={invoice} heading={heading} />
    </div>,
    document.body,
  );
}

/**
 * Props that make a table row open its invoice when clicked or on Enter,
 * where the invoice number is plain text and never a link (client
 * 2026-12-14). Empty when there is nothing to open.
 */
export function openInvoiceRowProps(onOpen: (() => void) | null) {
  if (!onOpen) return {};
  return {
    className: "cursor-pointer",
    tabIndex: 0,
    title: "Open the invoice",
    onClick: onOpen,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onOpen();
      }
    },
  };
}

/** Buttons for a payment that covers several invoices, under the title. */
export function InvoiceSwitcher({
  numbers,
  index,
  onSelect,
}: {
  numbers: string[];
  index: number;
  onSelect: (index: number) => void;
}) {
  if (numbers.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {numbers.map((number, position) => (
        <Button
          key={number}
          size="sm"
          variant={position === index ? "default" : "outline"}
          className="h-7 px-2.5 text-xs tabular-nums"
          onClick={() => onSelect(position)}
        >
          {number}
        </Button>
      ))}
    </div>
  );
}
