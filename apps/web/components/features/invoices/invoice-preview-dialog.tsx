"use client";

import { useQuery } from "@tanstack/react-query";
import { Download, ImageDown, Loader2, Printer } from "lucide-react";
import {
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
import {
  createWarehousePosInvoicePdf,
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
 * Opens one invoice as a picture of the printed page (client review
 * 2026-12-12), with Download PDF, Download Image and Print. Used by the
 * retailer, the wholesaler and admin alike.
 */
export function InvoicePreviewDialog({
  invoiceId,
  posSaleId = null,
  onClose,
}: {
  invoiceId: number | null;
  /** A POS sale's receipt, shown in the same layout (customer detail). */
  posSaleId?: number | null;
  onClose: () => void;
}) {
  const invoice = useQuery({
    queryKey: ["invoiceDocument", invoiceId, posSaleId],
    queryFn: () =>
      invoiceId !== null
        ? orpc.invoiceDocument.get.call({ invoiceId })
        : orpc.invoiceDocument.getPosSale.call({ saleId: posSaleId! }),
    enabled: invoiceId !== null || posSaleId !== null,
    retry: false,
  });
  const [busy, setBusy] = useState<Busy>(null);
  // An unscaled copy, off screen, is what the PDF and image are made from.
  const captureRef = useRef<HTMLDivElement>(null);
  const data = invoice.data;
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
        const pdf = await createWarehousePosInvoicePdf(element);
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
    <Dialog
      open={invoiceId !== null || posSaleId !== null}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent className="flex max-h-[92vh] w-[calc(100vw-1.5rem)] flex-col gap-3 p-3 sm:max-w-[880px] sm:p-5">
        <DialogHeader className="pr-8">
          <DialogTitle className="tabular-nums">
            Invoice {data?.invoiceNumber ?? ""}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Preview of the printed invoice with download and print options.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg bg-muted/60 p-2 sm:p-4">
          {invoice.isLoading ? (
            <Skeleton className="mx-auto aspect-[210/297] w-full max-w-[794px]" />
          ) : invoice.isError || !data ? (
            <p className="p-10 text-center text-sm text-muted-foreground">
              This invoice could not be loaded.
            </p>
          ) : (
            <ScaledPage>
              <InvoiceDocument invoice={data} />
            </ScaledPage>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 sm:flex sm:justify-end">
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

        {data ? <OffscreenCopy captureRef={captureRef} invoice={data} /> : null}
      </DialogContent>
    </Dialog>
  );
}

/** Shrinks the A4-width page to fit the dialog, like looking at a picture. */
function ScaledPage({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const next = Math.min(1, outer.current.clientWidth / INVOICE_PAGE_WIDTH);
      setScale(next);
      setHeight(inner.current.offsetHeight * next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={outer}
      className="w-full overflow-hidden"
      style={{ height: height ?? undefined }}
    >
      <div
        ref={inner}
        className="mx-auto origin-top-left shadow-md"
        style={{
          width: INVOICE_PAGE_WIDTH,
          transform: `scale(${scale})`,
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
}: {
  captureRef: RefObject<HTMLDivElement | null>;
  invoice: InvoiceDocumentData;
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
      <InvoiceDocument ref={captureRef} invoice={invoice} />
    </div>,
    document.body,
  );
}
