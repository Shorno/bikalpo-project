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
 * Size, Qty, Rate, Amount),
 * totals with Paid and Balance Due under the Grand Total, the delivery note
 * line and the footer. Laid out on an A4-width page;
 * `data-invoice-block` marks rows the PDF must not split across pages.
 */
export const InvoiceDocument = forwardRef<
  HTMLDivElement,
  { invoice: InvoiceDocumentData; heading?: string }
>(function InvoiceDocument({ invoice, heading = "BIKALPO INVOICE" }, ref) {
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
          {heading}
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
      {/* Fixed column widths on the A4 page (682px inside the margins), with
          the totals in the same table so every amount lines up under the
          Amount column (client 2026-12-14). */}
      <table className="mt-2 w-full table-fixed border-collapse">
        <colgroup>
          <col style={{ width: 128 }} />
          <col />
          <col style={{ width: 64 }} />
          <col style={{ width: 104 }} />
          <col style={{ width: 120 }} />
        </colgroup>
        <thead>
          <tr
            data-invoice-block
            className="border-y border-zinc-300 bg-zinc-50 text-xs font-semibold uppercase tracking-wide text-zinc-600"
          >
            <th className="px-2 py-2 text-left">Product ID</th>
            <th className="px-2 py-2 text-left">Product Name Variant</th>
            <th className="px-2 py-2 text-right">Qty</th>
            <th className="px-2 py-2 text-right">Rate</th>
            <th className="px-2 py-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr
              key={item.id}
              data-invoice-block
              className="border-b border-zinc-200 align-top"
            >
              <td className="px-2 py-2.5 tabular-nums tracking-wide text-zinc-700">
                {item.sku ?? "—"}
              </td>
              <td className="break-words px-2 py-2.5">{item.title}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">
                {item.quantity.toLocaleString("en-IN")}
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">
                {money(item.unitPrice)}
              </td>
              <td className="px-2 py-2.5 text-right font-medium tabular-nums">
                {money(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr aria-hidden>
            <td colSpan={5} className="h-3" />
          </tr>
          {totalRows.map(([label, value]) => (
            <tr key={label} data-invoice-block>
              <td colSpan={2} />
              <td colSpan={2} className="px-2 py-0.5 text-zinc-600">
                {label}
              </td>
              <td className="px-2 py-0.5 text-right tabular-nums">
                {money(value)}
              </td>
            </tr>
          ))}
          <tr data-invoice-block className="text-base font-bold">
            <td colSpan={2} />
            <td
              colSpan={2}
              className="border-t-2 border-zinc-900 px-2 pt-2 pb-1"
            >
              GRAND TOTAL
            </td>
            <td className="border-t-2 border-zinc-900 px-2 pt-2 pb-1 text-right tabular-nums">
              {money(totals.grandTotal)}
            </td>
          </tr>
          {/* Paid so far and what is left, as of when the invoice is opened
              or printed: the usual invoice convention (2026-12-14). */}
          <tr data-invoice-block>
            <td colSpan={2} />
            <td colSpan={2} className="px-2 py-0.5 text-zinc-600">
              Paid
            </td>
            <td className="px-2 py-0.5 text-right tabular-nums">
              {totals.paid > 0 ? `− ${money(totals.paid)}` : money(0)}
            </td>
          </tr>
          <tr data-invoice-block className="font-bold">
            <td colSpan={2} />
            <td colSpan={2} className="border-t border-zinc-300 px-2 pt-2">
              BALANCE DUE
            </td>
            <td className="border-t border-zinc-300 px-2 pt-2 text-right tabular-nums">
              {money(Math.max(customer.due, 0))}
            </td>
          </tr>
        </tfoot>
      </table>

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
