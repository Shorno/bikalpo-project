"use client";

import { QRCodeSVG } from "qrcode.react";
import { forwardRef } from "react";
import type { orpc } from "@/utils/orpc";

export type InvoiceDocumentData = Awaited<
  ReturnType<typeof orpc.invoiceDocument.get.call>
>;

/** Width of an A4 page at 96 dpi; the PDF keeps this proportion. */
export const INVOICE_PAGE_WIDTH = 794;

const money = (value: number) =>
  `৳ ${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

function formatDate(value: string | Date | null | undefined) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string | Date) {
  const date = new Date(value);
  return `${formatDate(date)} ${date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

/**
 * The client's invoice, as a picture or PDF (review 2026-12-12): title, seller
 * and seller code, invoice number with a QR code, the customer block (no
 * customer ID), product rows (13-digit Product ID, Product Name Type/Brand
 * Size, Qty, Price),
 * totals with Paid and Balance Due under the Grand Total, the delivery note
 * line and the footer. Laid out on an A4-width page;
 * `data-invoice-block` marks rows the PDF must not split across pages.
 */
export const InvoiceDocument = forwardRef<
  HTMLDivElement,
  { invoice: InvoiceDocumentData }
>(function InvoiceDocument({ invoice }, ref) {
  const { seller, customer, totals } = invoice;
  const deliveryDate = formatDate(invoice.deliveryDate);
  const noteLine = [invoice.note, deliveryDate].filter(Boolean).join(" / ");
  const totalRows: [string, number, boolean?][] = [
    ["Subtotal", totals.subtotal],
    ["Product Discount", totals.productDiscount],
    ...(totals.otherDiscount > 0
      ? [["Other Discount", totals.otherDiscount] as [string, number]]
      : []),
    ["VAT / Tax", totals.tax],
    ["Delivery Charge", totals.deliveryCharge],
    ["Shipping Charge", totals.shippingCharge],
    ...(totals.otherCharge > 0
      ? [["Other Charge", totals.otherCharge] as [string, number]]
      : []),
  ];

  return (
    <div
      ref={ref}
      className="flex flex-col bg-white px-14 py-12 text-[13px] leading-relaxed text-zinc-900"
      style={{ width: INVOICE_PAGE_WIDTH, minHeight: 1123 }}
    >
      <header data-invoice-block className="border-y-2 border-zinc-900 py-3">
        <h1 className="text-center text-lg font-bold tracking-[0.35em]">
          BIKALPO INVOICE
        </h1>
      </header>

      <section
        data-invoice-block
        className="flex items-start justify-between gap-6 pt-6"
      >
        <div className="min-w-0">
          <p className="text-base font-semibold">
            {seller.name}
            {seller.code ? (
              <span className="font-normal text-zinc-500">
                {" "}
                ({seller.code})
              </span>
            ) : null}
          </p>
          <p className="mt-2 inline-block rounded border border-zinc-300 bg-zinc-50 px-3 py-1 font-mono text-sm font-semibold tracking-wide">
            {invoice.invoiceNumber}
          </p>
        </div>
        <QRCodeSVG
          value={invoice.invoiceNumber}
          size={92}
          level="M"
          className="shrink-0"
          aria-label={`QR code for ${invoice.invoiceNumber}`}
        />
      </section>

      <section
        data-invoice-block
        className="mt-6 border-b-2 border-zinc-900 pb-5 text-center"
      >
        <p className="text-base font-semibold">{customer.name}</p>
        {customer.location ? (
          <p className="text-zinc-600">{customer.location}</p>
        ) : null}
        {customer.phone ? (
          <p className="tabular-nums text-zinc-600">{customer.phone}</p>
        ) : null}
        <p className="mt-1 font-semibold">
          {customer.paid ? "Paid" : `Due ${money(customer.due)}`}
          {customer.paymentMethod ? ` (${customer.paymentMethod})` : null}
        </p>
      </section>

      <h2
        data-invoice-block
        className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500"
      >
        Product Details
      </h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr
            data-invoice-block
            className="border-y border-zinc-300 bg-zinc-50 text-left text-xs font-semibold uppercase tracking-wide text-zinc-600"
          >
            <th className="w-[160px] px-2 py-2">Product ID</th>
            <th className="px-2 py-2">Product Name Variant</th>
            <th className="w-[56px] px-2 py-2 text-right">Qty</th>
            <th className="w-[110px] px-2 py-2 text-right">Price</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr
              key={item.id}
              data-invoice-block
              className="border-b border-zinc-200 align-top"
            >
              <td className="px-2 py-2 font-mono text-xs text-zinc-600">
                {item.sku ?? "—"}
              </td>
              <td className="px-2 py-2">{item.title}</td>
              <td className="px-2 py-2 text-right tabular-nums">
                {item.quantity}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {money(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <section data-invoice-block className="mt-5 ml-auto w-[300px]">
        {totalRows.map(([label, value]) => (
          <div key={label} className="flex justify-between py-0.5">
            <span className="text-zinc-600">{label}</span>
            <span className="tabular-nums">{money(value)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t-2 border-zinc-900 pt-2 text-base font-bold">
          <span>GRAND TOTAL</span>
          <span className="tabular-nums">{money(totals.grandTotal)}</span>
        </div>
        {/* What is paid so far and what is left, as of when the invoice is
            opened or printed: the usual invoice convention (2026-12-14). */}
        <div className="mt-2 flex justify-between py-0.5">
          <span className="text-zinc-600">Paid</span>
          <span className="tabular-nums">
            {totals.paid > 0 ? `− ${money(totals.paid)}` : money(0)}
          </span>
        </div>
        <div className="mt-1 flex justify-between border-t border-zinc-300 pt-2 font-bold">
          <span>BALANCE DUE</span>
          <span className="tabular-nums">
            {money(Math.max(customer.due, 0))}
          </span>
        </div>
      </section>

      {noteLine ? (
        <p data-invoice-block className="mt-8 text-zinc-700">
          → {noteLine}
        </p>
      ) : null}

      <footer
        data-invoice-block
        className="mt-auto border-t border-zinc-300 pt-4 text-xs text-zinc-500"
      >
        <div className="flex justify-between">
          <span>Powered by Bikalpo.com</span>
          <span className="tabular-nums">
            {formatDateTime(invoice.createdAt)}
          </span>
        </div>
        <p className="mt-1 text-center">Thank you for shopping with Bikalpo.</p>
      </footer>
    </div>
  );
});
