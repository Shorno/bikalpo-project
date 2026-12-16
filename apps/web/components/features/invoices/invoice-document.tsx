"use client";

import { forwardRef } from "react";
import { Barcode } from "@/components/features/labels/barcode";
import type { orpc } from "@/utils/orpc";

export type InvoiceDocumentData = Awaited<
  ReturnType<typeof orpc.invoiceDocument.get.call>
>;

/**
 * Width of the POS-size invoice (client sample no. 3, 2026-12-17): a narrow
 * receipt, about 80 mm. The PDF keeps this width and grows in height.
 */
export const INVOICE_PAGE_WIDTH = 380;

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

/**
 * "Name - Type - Size" with each "- part" kept whole, so a wrapped line
 * starts with "- 12KG" and never ends on a hyphen (sample no. 3).
 */
function LineTitle({ title }: { title: string }) {
  const [first, ...rest] = title.split(" - ");
  return (
    <>
      {first}
      {rest.map((part, index) => (
        <span key={index}>
          {" "}
          <span className="whitespace-nowrap">- {part}</span>
        </span>
      ))}
    </>
  );
}

/** The dashed rule between the receipt's sections. */
function Rule({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`border-t border-dashed border-zinc-800 ${className ?? ""}`}
    />
  );
}

/**
 * The client's POS-size invoice (sample no. 3, 2026-12-17), used everywhere
 * an invoice opens (customer and supplier Payment History, order and
 * invoicing pages, admin): a narrow receipt in a typewriter face with a
 * faint Bikalpo mark behind it. INVOICE; the ID and the date and time, the
 * seller; the customer centred (name, location, phone); Description · QTY ·
 * Price rows, each with its variant and [13-digit Product ID], between
 * dashed rules; the note beside Subtotal, Tax %, Discount %, any charges and
 * the Total; the Authority signature line; and a barcode of the invoice ID
 * at the bottom. `data-invoice-block` marks rows the PDF must not split.
 */
export const InvoiceDocument = forwardRef<
  HTMLDivElement,
  { invoice: InvoiceDocumentData; heading?: string }
>(function InvoiceDocument({ invoice, heading = "INVOICE" }, ref) {
  const { seller, customer, totals } = invoice;
  const deliveryDate = formatDate(invoice.deliveryDate);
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
  const notes = [
    invoice.note,
    deliveryDate ? `Delivery: ${deliveryDate}` : null,
  ].filter(Boolean) as string[];

  return (
    <div
      ref={ref}
      className="relative overflow-hidden bg-white px-5 pt-6 pb-5 text-[12px] leading-snug text-zinc-900"
      style={{
        width: INVOICE_PAGE_WIDTH,
        fontFamily: '"Courier New", Courier, monospace',
      }}
    >
      {/* The website's header icon (the B, no text) in one colour, faint
          behind the receipt (user, 2026-12-15). */}
      {/* biome-ignore lint/performance/noImgElement: captured by html2canvas */}
      <img
        src="/logos/bikalpo-icon-mono.png"
        alt=""
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 w-[260px] -translate-x-1/2 -translate-y-1/2 opacity-[0.06]"
      />

      <header data-invoice-block className="relative">
        <h1
          className={`text-center font-bold tracking-wider ${
            heading.length > 10 ? "text-[22px]" : "text-[28px]"
          }`}
        >
          {heading}
        </h1>
        <Rule className="mt-2" />
        <div className="flex items-baseline justify-between gap-2 pt-1.5 tabular-nums">
          <span className="min-w-0 break-all">ID: {invoice.invoiceNumber}</span>
          <span className="shrink-0">{formatDateTime(invoice.createdAt)}</span>
        </div>
        <p className="pb-1.5">
          {seller.name}
          {seller.code ? (
            <span className="text-zinc-600"> ({seller.code})</span>
          ) : null}
        </p>
      </header>

      <Rule />
      <section
        data-invoice-block
        className="relative py-2 text-center text-[13px]"
      >
        <p>{customer.name}</p>
        {customer.location ? <p>{customer.location}</p> : null}
        {customer.phone ? (
          <p className="tabular-nums">{customer.phone}</p>
        ) : null}
      </section>
      <Rule />

      <table className="relative w-full table-fixed border-collapse">
        <colgroup>
          <col />
          <col style={{ width: 40 }} />
          <col style={{ width: 92 }} />
        </colgroup>
        <thead>
          <tr
            data-invoice-block
            className="border-b border-dashed border-zinc-800 text-[13px]"
          >
            <th className="py-1.5 text-left font-normal">Description</th>
            <th className="py-1.5 text-center font-normal">QTY</th>
            <th className="py-1.5 text-right font-normal">Price</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item) => (
            <tr
              key={item.id}
              data-invoice-block
              className="border-b border-dashed border-zinc-800 align-top"
            >
              <td className="break-words py-1.5 pr-2">
                <LineTitle title={item.title} />
                {item.sku ? (
                  <span className="whitespace-nowrap tabular-nums">
                    {"  "}[ {item.sku} ]
                  </span>
                ) : null}
              </td>
              <td className="py-1.5 text-center tabular-nums">
                {item.quantity.toLocaleString("en-IN")}
              </td>
              <td className="py-1.5 text-right tabular-nums">
                {money(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Note on the left, the totals on the right of a rule (sample 3). */}
      <section data-invoice-block className="relative flex gap-3 pt-2.5">
        <div className="min-w-0 flex-1 break-words">
          {notes.length > 0 ? (
            <>
              <p>Note:</p>
              {notes.map((line) => (
                <p key={line} className="pl-2 -indent-2">
                  - {line}
                </p>
              ))}
            </>
          ) : null}
        </div>
        <div className="w-[56%] shrink-0 border-l border-zinc-900 pl-3">
          {totalRows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <span>{label}:</span>
              <span className="tabular-nums">{amount(value)}</span>
            </div>
          ))}
          <Rule className="my-1.5" />
          <div className="flex justify-between gap-2 text-[15px] font-bold">
            <span>Total :</span>
            <span className="tabular-nums">{money(totals.grandTotal)}</span>
          </div>
        </div>
      </section>

      <Rule className="mt-3" />
      <footer data-invoice-block className="relative">
        <div className="mx-auto mt-10 w-[160px] border-t border-zinc-900 pt-1 text-center">
          Authority
        </div>
        <Rule className="mt-3" />
        <Barcode
          code={invoice.invoiceNumber}
          style={{ width: 250, height: 46, margin: "12px auto 0" }}
        />
        <p className="mt-1 text-center text-[13px] tabular-nums">
          [ {invoice.invoiceNumber} ]
        </p>
      </footer>
    </div>
  );
});
