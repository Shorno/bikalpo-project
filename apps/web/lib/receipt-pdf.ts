import { PDFDocument } from "pdf-lib";

/** 80 mm, the POS receipt width, in PDF points. */
const RECEIPT_WIDTH_PT = (80 / 25.4) * 72;

/**
 * One continuous receipt page from an invoice element (client sample no. 3,
 * 2026-12-17): 80 mm wide and as tall as the invoice, never split across
 * A4 pages.
 */
export async function createReceiptPdf(element: HTMLElement) {
  await document.fonts.ready;
  await Promise.all(
    Array.from(element.querySelectorAll("img")).map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete) return resolve();
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        }),
    ),
  );
  const { default: html2canvas } = await import("html2canvas-pro");
  const canvas = await html2canvas(element, {
    backgroundColor: "#ffffff",
    logging: false,
    scale: 3,
    useCORS: true,
  });
  const height = (canvas.height / canvas.width) * RECEIPT_WIDTH_PT;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([RECEIPT_WIDTH_PT, height]);
  const image = await pdf.embedPng(canvas.toDataURL("image/png"));
  page.drawImage(image, { x: 0, y: 0, width: RECEIPT_WIDTH_PT, height });
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}
