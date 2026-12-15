"use client";

import { QRCodeSVG } from "qrcode.react";
import { forwardRef } from "react";
import type { orpc } from "@/utils/orpc";

export type InvoiceDocumentData = Awaited<
  ReturnType<typeof orpc.invoiceDocument.get.call>
>;

/** Width of an A4 page at 96 dpi; the PDF keeps this proportion. */
export const INVOICE_PAGE_WIDTH = 794;

/** Amounts with two decimals, e.g. 1,234.50 (client invoice 2026-12-15). */
const amount = (value: number) =>
  value.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const money = (value: number) => `৳ ${amount(value)}`;

function formatDate(value: string | Date | null | undefined) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** "15 Apr 2026 10:30 AM", as on the client's invoice. */
function formatDateTime(value: string | Date) {
  const date = new Date(value);
  return `${formatDate(date)} ${date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

const percent = (rate: number | null | undefined) =>
  rate ? ` ${Number(rate.toFixed(2))}%` : "";

/** The dashed rule between the client's sections. */
function Rule({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`border-t-2 border-dashed border-zinc-800 ${className ?? ""}`}
    />
  );
}

/**
 * The client's A4 invoice (2026-12-15), used everywhere an invoice opens
 * (customer and supplier Payment History, order and invoicing pages, admin):
 * a framed page in a typewriter face with a faint Bikalpo mark behind it;
 * INVOICE with the QR code; the ID, the seller and the date and time; the
 * customer centred (name, location, phone); Description (name, variant and
 * [13-digit Product ID]) · QTY · Price rows between dashed rules; Subtotal,
 * Tax %, Discount % and any charges beside a rule, then the Total; the note;
 * and the Authority signature line. `data-invoice-block` marks rows the PDF
 * must not split across pages.
 */
export const InvoiceDocument = forwardRef<
  HTMLDivElement,
  { invoice: InvoiceDocumentData; heading?: string }
>(function InvoiceDocument({ invoice, heading = "INVOICE" }, ref) {
  const { seller, customer, totals } = invoice;
  const deliveryDate = formatDate(invoice.deliveryDate);
  const noteLine = [invoice.note, deliveryDate].filter(Boolean).join(" / ");
  const discount = totals.productDiscount + totals.otherDiscount;
  const totalRows: [string, number][] = [
    ["Subtotal", totals.subtotal],
    [`Tax${percent(totals.rates?.tax)}`, totals.tax],
    [`Discount${percent(totals.rates?.discount)}`, discount],
    ...(totals.deliveryCharge > 0
      ? [["Delivery", totals.deliveryCharge] as [string, number]]
      : []),
    ...(totals.shippingCharge > 0
      ? [["Shipping", totals.shippingCharge] as [string, number]]
      : []),
    ...(totals.otherCharge > 0
      ? [["Other", totals.otherCharge] as [string, number]]
      : []),
  ];

  return (
    <div
      ref={ref}
      className="flex flex-col bg-white p-7 text-zinc-900"
      style={{
        width: INVOICE_PAGE_WIDTH,
        minHeight: 1123,
        fontFamily: '"Courier New", Courier, monospace',
      }}
    >
      <div className="relative flex flex-1 flex-col border-2 border-zinc-900 px-9 pt-7 pb-10 text-[17px] leading-snug">
        {/* The website's header icon (the B, no text) in one colour, faint
            behind the page (user, 2026-12-15): bikalpo-icon-mono.png is
            bikalpo-logo.jpg with its white background removed. */}
        {/* biome-ignore lint/performance/noImgElement: captured by html2canvas */}
        <img
          src="/logos/bikalpo-icon-mono.png"
          alt=""
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 w-[380px] -translate-x-1/2 -translate-y-1/2 opacity-[0.06]"
        />

        <header data-invoice-block className="relative flex gap-6">
          <div className="min-w-0 flex-1">
            <h1
              className={`text-center font-bold tracking-wider ${
                heading.length > 10 ? "text-4xl" : "text-5xl"
              }`}
            >
              {heading}
            </h1>
            <Rule className="mt-5" />
            <p className="mt-3 text-[19px] tabular-nums">
              ID: {invoice.invoiceNumber}
            </p>
            <p className="text-[19px]">
              {seller.name}
              {seller.code ? (
                <span className="text-[15px] text-zinc-600">
                  {" "}
                  ({seller.code})
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end justify-between gap-3">
            <QRCodeSVG
              value={invoice.invoiceNumber}
              size={124}
              level="M"
              aria-label={`QR code for ${invoice.invoiceNumber}`}
            />
            <p className="text-[15px] tabular-nums">
              {formatDateTime(invoice.createdAt)}
            </p>
          </div>
        </header>

        <Rule className="mt-3" />
        <section data-invoice-block className="relative py-4 text-center text-[19px]">
          <p>{customer.name}</p>
          {customer.location ? <p>{customer.location}</p> : null}
          {customer.phone ? <p className="tabular-nums">{customer.phone}</p> : null}
        </section>
        <Rule />

        <table className="relative w-full table-fixed border-collapse">
          <colgroup>
            <col />
            <col style={{ width: 96 }} />
            <col style={{ width: 150 }} />
          </colgroup>
          <thead>
            <tr data-invoice-block className="border-b-2 border-dashed border-zinc-800 text-[19px]">
              <th className="py-3 text-left font-normal">Description</th>
              <th className="py-3 text-center font-normal">QTY</th>
              <th className="py-3 text-right font-normal">Price</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr
                key={item.id}
                data-invoice-block
                className="border-b-2 border-dashed border-zinc-800 align-top"
              >
                <td className="break-words py-3 pr-3">
                  {item.title}
                  {item.sku ? (
                    <span className="whitespace-nowrap tabular-nums">
                      {"  "}[ {item.sku} ]
                    </span>
                  ) : null}
                </td>
                <td className="py-3 text-center tabular-nums">
                  {item.quantity.toLocaleString("en-IN")}
                </td>
                <td className="py-3 text-right tabular-nums">
                  {money(item.lineTotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <section data-invoice-block className="relative mt-8 flex justify-end">
          <div className="w-[52%] border-l-2 border-zinc-900 pl-6">
            {totalRows.map(([label, value]) => (
              <div
                key={label}
                className="flex justify-between gap-4 py-0.5 text-[19px]"
              >
                <span>{label}:</span>
                <span className="tabular-nums">{amount(value)}</span>
              </div>
            ))}
            <Rule className="my-2" />
            <div className="flex justify-between gap-4 text-[26px] font-bold">
              <span>Total :</span>
              <span className="tabular-nums">{money(totals.grandTotal)}</span>
            </div>
          </div>
        </section>

        <Rule className="mt-10" />
        {noteLine ? (
          <>
            <p data-invoice-block className="relative py-5 text-center text-[19px]">
              Note: {noteLine}
            </p>
            <Rule />
          </>
        ) : null}

        <footer data-invoice-block className="relative mt-auto flex justify-end pt-20">
          <div className="w-[300px] border-t-2 border-zinc-900 pt-2 text-center text-[19px]">
            Authority
          </div>
        </footer>
      </div>
    </div>
  );
});
