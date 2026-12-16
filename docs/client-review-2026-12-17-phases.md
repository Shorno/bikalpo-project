# Client review 2026-12-17: purchase, estimates, contacts and order detail

Source: the 2026-12-17 meeting transcript (Bangla), Rony reviewing the retailer and wholesaler portals live. Near the end, Shorno read back the agreed changes one by one (from "আচ্ছা। আরেকবার ওভারভিউ করি তাইলে" to "আজকের ভিতরে হয়ে যাবে আশা করি"). Rony's scope at the close: **Contacts, Estimates, Purchase Management and Orders** ("কন্টাক্ট, এস্টিমেট... পার্চেস ম্যানেজমেন্ট এবং অর্ডার... এই কয়টা").

Not part of this plan: the middle of the call about the FFBPL / 3D site, VPS and load testing (another project), and the payment gateway / barcode / subscription cost questions (business follow-ups, listed at the end).

---

## 1. Shorno's read-back at the end of the meeting

These are the items Shorno listed and Rony accepted:

**Purchase Management**
1. Purchase Order list: the **Status column moves to the right**.
2. Purchase Order detail: the product row shows the **Type (New / Exchange)** with the name. The **brand name goes**, and the Variant column keeps **only the variant**. Column headers stay as they are.
3. Estimate list, **mobile**: Status is shown as an **icon**.
4. Estimate list, **mobile**: laid out **the same as the Purchase Order list on mobile**.
5. Estimate detail, **mobile**: laid out **the same as the Purchase Order detail on mobile**. Rony then added that the estimate's **purchase information block** must be arranged like the PO's. He said Subtotal / Discount / Amount are fine.

**Contacts (retailer → Suppliers)**

6. A **Pay button on every order, for every supplier** (manual or platform).
7. The invoice changes to **sample no. 3** of the three Rony sent (the one with the barcode at the bottom).
8. The invoice must **not scroll**.
9. A **payment icon** on each order row in the supplier's Purchase History (same item as 6).
10. Supplier → order → **order detail = the Purchase Management order detail** (already true; Rony agreed).
11. Wholesaler → Customer → detail → order detail must be **exactly like** retailer → Supplier → detail → order detail.

**Wholesaler panel (order detail)**

12. The **requested quantity goes in brackets to the right of the approved quantity**.
13. **No Value column.**

Asked and answered: after a payment, its record shows under **Finance & Accounts → transactions**, and the bill PDF is created there. Shorno: "this can wait". Rony agreed.

## 2. Agreed in the meeting but missing from the read-back

| # | Item | Where it was said |
|---|---|---|
| A | **Estimate detail: "Unit Price" → "Rate", "Total" → "Value"**, the same as the PO detail. Shorno confirmed it out loud ("এস্টিমেট আপডেট। ইউনিট প্রাইসের পরিবর্তে রেট, আর টোটালের পরিবর্তে হচ্ছে ভ্যালু"). | Estimate detail review |
| B | **Remove the invoice ID shown above the invoice** (the dialog title). The ID is already printed inside the invoice ("ইনভয়েস আইডি আমার ইনভয়েসের ভিতরেই আছে তো" → "সরায় দেওয়া লাগবে"). | First invoice review |
| C | **Back button returns to the page you came from.** Supplier detail → order detail → Back must land on the **supplier detail**, not the Purchase Order list. Rony was firm ("নো, নো, ওভাবেই হবে। ওই যে সাপ্লাইয়ার ডিটেইলে চলে আসবে"). The same applies to Customer detail → order detail. | Supplier → order detail |
| D | **Pay form rules:** Supplier filled in automatically. **Bill No generated automatically.** Payment Date filled in and editable. Payment Method and Account use their defaults. **Reference = every due invoice of that order, all selected by default**; the user can untick any of them. **One invoice selected → amount editable. Several selected → amount fixed to their sum, not editable** (so each invoice's paid amount can be tracked). The rest of the form stays as is. The form's item table stays as is for now ("আপাতত রেখে দেন"). | Pay walkthrough |
| E | **Wholesaler order detail columns follow the PO detail once the order is accepted** (Rony corrected "after delivery" to **"after acceptance"**). While pending, the Qty cell is the **input box followed by "(requested)" on its right**. After acceptance it reads **approved (requested)**. 7 columns → 5. | Pending order review |
| F | **Checkout problem**: Rony could not place an order from the store ("the earlier checkout problem is still there"). Shorno also saw a missing selection option and an intermittent issue, then used an estimate to make the order instead. **Not diagnosed.** | Pending order test |
| G | **Edit Accepted / Partial on wholesaler Sales Orders**: Rony asked where they are ("পার্শিয়াল কোথায় আছে? এডিট এক্সেপ্টেড কোথায় আছে?"). The bracket change (E) partly answers it, but the filter question was left open. | Sales Orders review |
| H | **Manual customers' payments**: Rony asked how a wholesaler records a payment from an unregistered (manual) customer. Shorno: the button exists but is disabled. At the close Rony said "customer is fine for now"; only suppliers get Pay on every order. | Customer detail |
| I | **Offers**: Create = full page, View = modal, Edit = full page. **Already built and on main (aa75f90a, 2026-12-16).** Rony wants it "early today" so he can link offers to purchases. It needs to reach production. | End of meeting |
| J | A supplier Payment History row opened a **deleted purchase order** and showed an error (57,000 / 58,000 rows). Shorno: the PO was deleted from the data. Minor; the row should fail gracefully. | Supplier payment history |

---

## 3. Implementation phases

### Phase 1: Purchase Order list and detail (items 1, 2, C)
Files: `components/features/purchases/purchase-order-list-view.tsx`, `purchase-order-detail-view.tsx`, `retailer-purchase-order-detail.tsx`, `wholesaler-purchase-order-detail.tsx`.
- **List**: right-align the Status header and badge on desktop. It is already the last column but left-aligned. On mobile it stays a centred icon. Shared by the retailer and wholesaler PO lists.
- **Detail, desktop rows**: Product cell = `productName - saleType`, as the phone layout and the wholesaler order detail already do. Variant cell = `variantSize` only. Today it uses `variantLabel`, which is "Brand + Variant", e.g. "ACI + 50KG". Headers unchanged.
- **Back**: Supplier and Customer detail links add `?from=<path>`. The detail's Back goes to `from` when it is a same-portal dashboard path, otherwise to the list. Same for the order-management detail (Phase 3) and the manual purchase page.

**Done 2026-12-17.** The user widened Back: **every header Back button works like the browser's Back**.
- `components/navigation/back-link.tsx` (`BackLink`) with `lib/navigation-history.ts`. Each history entry carries an index in `history.state`. Back calls `router.back()` when there is an earlier in-app page. It uses the link's own `href` as a fallback when the page was opened directly (index 0) or when the previous page is a create / new / add / edit form.
- `HistoryIndexTracker` is mounted in `app/providers.tsx`.
- About 105 header Back links in all portals (shop, warehouse, sales, delivery, admin, public account pages) now use `BackLink`. The support ticket Back buttons use `canGoBackInApp()`.
- Checked in the browser:
  - Wholesaler: Suppliers → supplier → purchase → Back returns to the supplier. The same purchase opened directly → Back goes to its fallback.
  - Retailer: Suppliers → Algoverse → ORD-261215-00003 → Back returns to Algoverse.
  - Purchase Orders list: Status sits at the right edge.
  - PO detail rows read "Bashundhara LPG Gas Cylinder - New | 12KG".
- Seen, not changed: the manual purchase page shows product names saved at entry, e.g. "LPG Gas Cylinder - Omera + 45 KG cylinder". The brand and size are part of the stored name, not a display bug.

### Phase 2: Estimates match Purchase Orders (items 3, 4, 5, A)
Files: `components/features/estimates/warehouse-estimate-list.tsx`, `app/shop/(management)/dashboard/estimates/page.tsx`, `warehouse-estimate-detail.tsx`, `retailer-estimate-detail.tsx`.
- **Detail headers**: "Unit Price" → **Rate**, "Total" → **Value** (wholesaler and retailer).
- **List, mobile**: today it drops Item (4 columns) and shows the status as text. Change it to the PO list's mobile layout: 5 columns (ID · Name · Item · Amount · status **icon**), the same widths and short ID, reusing the PO status-icon style.
- **Detail, mobile**: Estimate Info block arranged like the PO detail's information block. Item rows use the PO phone layout (Product - Type / Product ID, Variant, Rate × Qty). Totals block unchanged.

**Done 2026-12-17.**
- New `components/features/estimates/estimate-detail-parts.tsx`:
  - `EstimateStatusBadge`: the PO badge style, with one icon per status.
  - `EstimateProductTable`: the PO table. On a computer: Product ID · Product Name · Variant · Qty · Rate · Value. On a phone: three columns.
  - `shortEstimateId` and the PO list's phone column widths.
- Both details (wholesaler and retailer) use the PO's `Panel` / `Field`: an "Estimate Information" panel and a "Product Details" panel. The totals are unchanged. The wholesaler detail no longer falls back to SKU.
- Both lists show all five columns on a phone: short ID, Name, Item, Amount and the status as an icon.
- Checked in the browser as the retailer, on a phone and on a computer, against PO ORD-261215-00003. The wholesaler pages use the same components but were not opened in the browser.

### Phase 3: Wholesaler order detail columns (items 12, 13, E, 11)
File: `app/warehouse/(management)/dashboard/order-management/[id]/page.tsx`. Customer detail → View opens this page, so item 11 follows from it.
- Merge "Requested Qty" and "Approved Qty" into **one Qty column**:
  - **Pending**: input box, then `(requested)` to its right.
  - **Accepted**: `approved (requested)` when they differ, `approved` alone when they match. The PO detail does the same.
- **Remove the Value column.** Columns become Product ID · Product Name (- Type) · Variant · Qty · Rate. The Payment Summary still shows the totals.
- Mobile: Product (name - type, variant · rate) and Qty.
- Check the Sales Orders status filter for Edit Accepted / Partial (item G) while here.

**Done 2026-12-17.**
- The Qty column shows:
  - **Pending**: the approval box (faded current stock until typed), then `(requested)`.
  - **Accepted**: `approved (requested)` when they differ, e.g. "2 (4)". The approved number stays orange when it is lower. Just `approved` when they match.
- The Value column is gone. Columns are Product ID · Product Name - Type · Variant · Qty · Rate.
- Phone: Product (name - type / variant · rate / Product ID) and Qty.
- Checked in the browser as Algoverse: ORD-261211-00002 (accepted, "2 (4)") and ORD-261216-00001 (pending, box + "(2)"), on a computer and a phone. Viewed only; nothing was accepted.
- **Item G**: the filter already has "Invoiced (Partial)". There is no "Edit Accepted" status because quantity edits are auto-accepted (f2b1d250). In the meeting, the bracket display was the answer to Rony's question, so no status was added. The wholesaler Orders list badge does not show "(Edited)" the way the retailer's PO list does; ask Rony if he wants it.

### Phase 4: Pay on every supplier order (items 6, 9, D)
Files: `components/features/suppliers/supplier-detail-view.tsx`, `supplier-pay-dialog.tsx`, and the API (`packages/api` purchase / payment routers).
- **Purchase History**: a **payment icon** on every order with a balance due, for **manual and platform suppliers**. Today Pay shows only for manual suppliers, as a text button. On the retailer's Suppliers page and on the wholesaler's own Suppliers page (as a buyer).
- **Pay form**:
  - Supplier read-only.
  - **Bill No auto-generated**, reusing the existing BL-number generator. Today it is a purchase picker.
  - Date defaults to today and can be changed.
  - Method and Account default.
  - **Reference No → a multi-select of the order's due invoices, all ticked by default.**
  - Amount: one invoice ticked → editable, capped at that invoice's due. Several ticked → **locked to the sum**.
  - Item table unchanged.
- **Backend**: one call that records the payment and **writes an allocation per invoice**, so each invoice's paid amount and balance are correct. Today payments are stored per order, `payment_allocation` is never written, and Payment History splits payments oldest-first.
  - Manual purchases: the purchase itself is the single "invoice".
  - Platform orders: the invoices the wholesaler generated.
- The payment shows in Payment History (one row per invoice, as today) and in Finance & Accounts transactions. The bill PDF there is **deferred**.

**Findings (checked 2026-12-17, before building):**
- Payments on a platform order are already **buyer-side** records: `services/purchase-payment.ts` → `recordPurchaseSettlement` inserts a `payment` on the order with the buyer's account and posts the buyer's purchase journal (used today for cash on delivery). The wholesaler's "Record Payment" button is disabled. So a retailer's Pay can't double-count against a wholesaler entry, which answers open question 2: the retailer's Pay records the payment and the wholesaler sees it in the customer's Payment History.
- `payment_allocation` (payment → invoice, amount) exists but nothing writes it. `invoice.paid_amount` stays 0, and Payment History splits order payments over invoices oldest-first (`helpers/payment-invoice-split.ts`).
- `payment` has **no bill number column**, so an auto Bill No needs a migration (0112). The BL-YYMMDD-NNNNN format already numbers purchase bills (manual purchases, Add Stock). A payment bill would use the same format with its own serial counted over payments, per owner and day.
- Manual purchases have no invoice rows. Their single reference is the purchase itself, so the amount stays editable.

**Build steps:**
1. Migration 0112: `payment.bill_no` (varchar, indexed per owner). Helper `nextPaymentBillNo`.
2. API `purchase.payOrderInvoices`: { orderId, invoiceIds[], amount, date, method, accountId, idempotencyKey }.
   - Checks: the order belongs to the buyer; every invoice belongs to the order and has a due balance. One invoice: amount ≤ its due. Several: amount = the sum of their dues.
   - In one transaction: insert the `payment` with bill_no and referenceNo = the invoice numbers; one `payment_allocation` row per invoice; update `invoice.paid_amount` and the order's paid/due; post the buyer's purchase journal (Finance & Accounts).
3. API: the order's due invoices for the form (number, total, paid, due).
   - Due = total − allocations − older unallocated order payments applied oldest-first, so old orders stay right.
   - `payment-invoice-split.ts` uses allocations first, then that oldest-first rule.
4. Manual purchases: `addManualPayment` also gets `paymentDate` and a generated bill_no.
5. UI `supplier-detail-view.tsx`: a payment icon (Wallet) on every Purchase History row with a due balance, for manual and platform suppliers, on the retailer and wholesaler Suppliers pages.
6. UI `supplier-pay-dialog.tsx`, the same Bill layout:
   - Supplier read-only. Bill No shows the next number, read-only. Payment Date defaults to today and can be changed. Method and Account default.
   - **Reference** = a checkbox list of the order's due invoices, all ticked. One ticked → Amount editable up to its due. Several ticked → Amount locked to their sum.
   - Item table unchanged.
7. Check in the browser on a manual purchase and on a platform order with 2+ invoices. Payments go into the shared production DB, so test payments are made only with the user's OK, using small amounts that can be removed.

**Still to decide:** an accepted platform order with **no invoice yet** has nothing to reference. Default: no Pay icon until it is invoiced.

**Done 2026-12-17 (not yet committed).** Migration 0112 applied to the shared DB. New: `services/supplier-order-pay.ts` (invoice dues, next bill no, `payOrderInvoices`), API `purchase.payOptions` and `purchase.payOrderInvoices`; `addManualPayment` takes `paymentDate` and saves a bill no. The supplier page's per-order Due now uses the same per-invoice balance as the form. The Pay form: Bill No shown read-only, an editable date (no future), Reference = invoice checkboxes (manual: the purchase), one ticked = editable amount, several = their total. Also: the wholesaler Orders list's Status sits on the right on desktop (user, 2026-12-17).
- Checked in the browser (retailer): Pay icons only on orders with a due, the form on a platform order and on a manual purchase, the phone layout. The server refused an amount over the due, an invoice from another order and a future date.
- Saved-payment test (user OK, 2026-12-17): ৳10 on ORD-261211-00002 gave bill BL-261217-00001, one allocation on INV-261211-1-00002, invoice and order due 5,840, Payment History row, journal Supplier Payable Dr / Cash on Hand Cr, Cash on Hand balance down ৳10. Then removed: payment, journal, event, and the three stored balances and order/invoice fields restored.
- **Not yet tested:** the several-invoice case (no order has 2+ due invoices); the wholesaler's view of the payment.
- The wholesaler's own accounts are not touched by the retailer's payment. It shows in that customer's Payment History.

### Phase 5: Invoice viewer (items 7, 8, B)
Files: `components/features/invoices/invoice-preview-dialog.tsx`, `invoice-document.tsx`.
- **Remove the invoice number from the dialog title.** Keep the download and print buttons.
- **No scrolling**: scale the whole invoice to fit the dialog height and width, so it reads like a picture with no scrollbar, on desktop and phone.
- **Layout = Rony's sample no. 3** (POS-receipt style, barcode at the bottom). Rony: "this is always the basic invoice". **Needs the sample file** (see Open questions). It replaces the A4 format from bc5d8fbf everywhere that format is used: Payment History (customer and supplier), order, invoicing, sales and admin.

**Done 2026-12-17 (not yet committed).** Sample saved as `docs/client-samples/invoice-pos-sample-3.webp`. `invoice-document.tsx` is now the 380px receipt (no QR; Code 128 barcode of the invoice ID at the bottom; note beside the totals). The dialog title is just "Invoice" / "Bill", and the receipt scales to fit width and height (up to 1.25×) with no scrollbar. PDF = one 80 mm-wide page as tall as the receipt (`lib/receipt-pdf.ts`), used for Download and Print; Image unchanged. Checked: an invoice on desktop, a purchase bill on a phone, and that the PDF builds.

### Phase 6: Checks and leftovers (items F, J, I)
- **Checkout (F)**: reproduce a retailer ordering from a wholesaler store with one item (New), Self Pickup and Courier, Pay Later and Pay Now. Find the missing option and the intermittent failure. Needs Rony's exact steps or a screen recording if it doesn't reproduce.

**Checkout (F) fixed 2026-12-17.** Cause: the store priced an Exchange cylinder at the New price, while placing the order takes off the exchange credit, so the totals never matched and every Exchange order failed with "Checkout totals changed. Review the refreshed summary." (the message seen in the meeting); New orders worked, hence "sometimes". Fix: the quote and the order use the same line key (variant + New/Exchange) and the quote prices Exchange less its credit; cards and cart show the Exchange price; Payment Method starts on Cash on delivery; the quote refreshes every 5 minutes and after a conflict; old SKU removed from cart lines; a wholesaler's order now lands on its Purchase Orders page (the link was `/warehouse/dashboard/purchases`). Tested with real orders, then cancelled: retailer Fresh Exchange + Omera New, Courier (ORD-261217-00005, ৳3,030), and test wholesaler Rahman Trading House, Omera, Self pickup (ORD-261217-00004, ৳1,530).
- **Deleted PO (J)**: a Payment History row whose purchase is gone shows "no longer available" instead of an error.
- **Offers (I)**: confirm aa75f90a is live on production. Rony needs it today.

---

## 4. Open questions to settle before or while building

1. **Which invoice sample?** Rony said "the second, the one with the barcode at the bottom", and Shorno settled on "the middle one, number three". We need the image or file in the repo, e.g. `docs/client-samples/`. Does it replace the A4 invoice everywhere, or only in Payment History and order views? Rony also said either the POS size or the current size works, as long as it doesn't scroll.
2. **Retailer paying a platform wholesaler (Phase 4)**: today the wholesaler records payments received ("Record Payment" on customer detail). If the retailer can also record a payment, the same money could be entered twice. Options: (a) the retailer's Pay creates the payment and the wholesaler sees it; (b) it waits for the wholesaler to confirm; (c) the retailer's entry is a separate payable record. (a) is the simplest; it needs a decision.
3. **Value column**: the read-back says no Value column on the wholesaler order detail, but also "the PO columns everywhere", and the PO detail has Value. The plan removes Value only on the wholesaler order detail and keeps it on the PO detail.
4. **"Status to the right"**: the plan reads this as right-aligning the existing last column. If Rony meant the order-tracking steps inside the PO detail, Phase 1 changes.
5. **Manual customer payments (H)**: leave the button disabled for now, as Rony said at the close?

## 5. Business follow-ups (not code)
Rony asked for answers on these; none were promised as code:
- **SSLCommerz**: setup ~৳25,000; monthly fee unknown (Shorno to check). Documents needed: NID, bank details, TIN, trade licence. Development is API integration, redirect and server-side verification. Rony is wary of the risk and doesn't want a gateway yet.
- **Barcode / QR code**: not in the current requirements. Rony wants a development cost estimate.
- **Subscription system**: an earlier plan Rony wants priced.
- **Timeline**: Rony wants progress faster overall.
