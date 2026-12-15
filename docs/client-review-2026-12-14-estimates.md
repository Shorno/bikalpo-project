# Estimates per the 2026-12-14 meeting and Rony's estimate document

Sources:
- The 2026-12-14 meeting transcript (estimate part, and the retailer Accept/Reject part at the end).
- Rony's estimate document (`Estemate.pdf`, shared 2026-12-15): the Create Estimate layout for desktop and mobile.

What already exists (2026-12-12/13): a wholesaler creates, edits, sends and deletes estimates with no salesman; the list has ID, Name, Item, Amount, Status and no KPIs; the detail is its own page; lines show the 13-digit Product ID; the over-5% approval rule.

## Rony's document: Create Estimate

Desktop:

| Area | Contents |
|---|---|
| Top right | **AMOUNT** ৳ total |
| Row 1 | **Payee Name \*** (search and pick the customer) · **ID No** (filled automatically) |
| Row 2 | **Discount**: `Select Offer` dropdown and the discount amount shown read-only · **Date \*** (filled automatically) |
| Item Entry | Table: **ID · PRODUCT NAME \* · VARIANT · QTY \* · RATE \*** · delete. The name cell is the product picker followed by "— Exchange" (or New). Variant shows the size, e.g. 22KG. **+ Add Row** |
| Bottom | **Attachment** (PDF or photo, max 10 MB) · **Note** · totals: Subtotal, **Discount** input, **VAT / Tax** input, **Amount** |
| Buttons | **Save Draft** · **Confirm** |

Mobile: the same header fields; each item is a card with "Omera LPG Gas Cylinder — Exchange", the size, the rate, the Product ID underneath, "QTY × 4" and delete. "Other parts are the same as the current mobile view."

This is the retailer's Stock Control → Add Stock layout, which Rony pointed at in the meeting.

## From the meeting, on top of the document

- Pick the **customer first**. Once picked, show the name, **location**, **due amount** and an **alert icon** if there is a warning about them.
- **New / Exchange per product** (he agreed per row over one toggle). Choosing it adds "- New" / "- Exchange" after the name.
- **Variant shows only the size.**
- **Edit uses the same screen as Create**, and New/Exchange can be changed there.
- Discount is entered at the bottom as a **% or a Taka amount**. It updates the discount at the top, which can't be edited directly, because of the over-5% approval rule (which stays).
- The **offer dropdown** goes in now as a placeholder. Offers don't exist yet.
- LPG naming: for LPG the **brand is already part of the product name**, so the line is "Product Name - New", not "Product - Brand - New".
- Wholesaler sees estimates in **two places**: Purchase Management (received) and Sales Management (sent). Retailer sees them in **one place**: Purchase Management, with **Accept or Reject**. Accepting converts the estimate to an order, which then follows the normal order flow.
- List: the **Suppliers/Customers search bar**, and only the **Status** and **Discount** filters.
- Detail: header with **Order Reference**, **Customer**, **Estimate Date**; **Offer %** only when an offer is assigned; drop VAT/Tax, Reward, Coupon and Total Discount rows; a **Discount Control** section at the bottom.
- Deferred: the **Value** column ("keep it, decide later"), real offers, "Source" (never explained).

## Phases

### Phase 1: data and backend
- Migration `0110`:
  - `estimate_item.cylinder_sale_mode` (new / exchange, null for non-LPG);
  - `estimate.attachment_url`, `estimate.attachment_name`;
  - `estimate.vat` (if VAT stays, see questions);
  - `estimate.discount_type` (percent / amount), so a Taka discount is kept as entered.
- Estimate catalog returns the **New and Exchange price** per variant, and whether Exchange is allowed.
- Create/update accept a single customer, per-line mode, attachment, discount type, VAT, and **draft vs confirm**. Draft is the existing `draft` status; Confirm sends it, or puts it in Pending above 5%.
- Converting an estimate to an order carries each line's New/Exchange into the order line (`order_item.cylinder_sale_mode`), so an Exchange line becomes an Exchange order line with its Exchange code.
- Line naming: LPG = product name + " - New/Exchange", no separate brand.
- A customer summary for the picked customer: location, due, alerts.

**Done (2026-12-15)**, migration `0110_estimate_entry_fields.sql` applied:
- `estimate`: `discount_type` (default percent), `vat`, `attachment_url`, `attachment_name`. `estimate_item`: `cylinder_sale_mode` (default `new`, like order lines, so non-LPG lines are `new`), `new_unit_price`, `exchange_credit_amount`.
- Exchange price = New price − the variant's exchange credit, only for an LPG product whose variant has Exchange on (the B2B order rule). Exchange on anything else is refused.
- Catalog products gain `isLpg`, `exchangeAllowed`, `newPrice`, `exchangePrice`, `exchangeProductCode`.
- Create/update take `cylinderSaleMode` per line plus optional `discountType`, `discountAmount`, `vat`, `attachmentUrl`/`attachmentName` and `asDraft`. Totals: subtotal − discount + VAT; over 5% effective discount → Pending. Shared in `helpers/estimate-pricing.ts`. The salesman form keeps working unchanged (all new fields optional).
- Warehouse Modify & Approve also takes a Taka discount and keeps VAT.
- Conversion copies the New/Exchange snapshot to the order line (Exchange lines expect the empties), the VAT to `order.tax_amount` and a % discount rate to `charge_rates`.
- LPG line label = the seller's product name (brand already in it); others "Product - Brand".
- Customer summary: the estimate customer list now carries `address`, `dueAmount` (billed orders) and `alerts` (for now: due unpaid over 30 days).

### Phase 2: Create / Edit Estimate page (wholesaler)
- A new page on the document's layout, replacing the POS-style form on the wholesaler's Create and Edit routes. The salesman panel keeps its own form.
- Payee → customer card (location, due, alert); ID No and Date automatic; AMOUNT top right.
- Item Entry rows: product picker, New/Exchange in front of the name for LPG products, size, qty, rate; Add Row; delete.
- Attachment upload (as on manual purchases), Note, Subtotal, Discount (% / ৳), VAT/Tax, Amount; the top discount line mirrors the bottom one, read-only; the Select Offer dropdown is a disabled placeholder.
- Save Draft / Confirm; mobile item cards as in the document.

**Done (2026-12-15)**: `components/features/estimates/warehouse-estimate-entry.tsx`, used by the wholesaler's Create and Edit routes (the sales panel keeps `SalesmanEstimateForm`).
- Payee search over connected customers; the card shows type, location, phone, Due and the alert icon. ID No and Date are read-only (made on save / the estimate's date).
- Item rows pick from the wholesaler's stock (search by Product ID, name, brand; the picker shows New and Exchange prices). LPG with Exchange on gets a New | Exchange toggle; LPG without it shows "— New". The ID column shows the Product ID for the chosen Type. Rate is read-only (open question 2 default). Mobile: one card per item.
- Discount at the bottom as % or ৳ (switching keeps the same discount); the top shows it read-only with the %; Select Offer is a disabled placeholder. VAT / Tax in ৳. Over 5% the button reads "Confirm for Approval".
- Save Draft shows only on Create and on draft estimates; Confirm sends (or Pending). After saving, the estimate's detail opens.
- Attachment upload goes to the `estimates` folder (added to the upload endpoint's folder list).

### Phase 3: Estimate detail page
- Header: Estimate ID, Customer, Phone, Estimate Date, Order Reference (the order it became), Reference (salesman or Direct), Status; Offer % row hidden until offers exist.
- Lines with the new naming; totals Subtotal, Discount, (VAT), Amount; Coupon, Reward, Delivery and Shipping rows removed.
- **Discount Control** at the bottom: offer placeholder plus % / ৳ input, updating the discount line; the approval actions (Approve, Modify & Approve, Reject) stay.
- Attachment link; Edit opens the Phase 2 page.

**Done (2026-12-15)** in `warehouse-estimate-detail.tsx`:
- Header: Estimate ID, Customer/Supplier, Phone, Estimate Date, Order Reference (the converted order's number, linking to it; `getEstimateDetail` now returns `orderReference`), Reference, Status. No Offer % row (no offers yet).
- Totals: Subtotal, Discount (with %), VAT / Tax only when above ৳0, Amount. Coupon, Reward, Delivery, Shipping and Total Discount rows removed.
- Attachment link above the note.
- Discount Control (Pending estimates only): Select Offer placeholder plus a % / ৳ input; the Discount and Amount lines above show the new figure, highlighted. Approve becomes "Modify & Approve" when it changed and sends the % or Taka discount (VAT kept). The old Modify & Approve dialog is gone. Reject unchanged.

### Phase 4: Estimate list and sidebars (wholesaler)
- The Suppliers/Customers search bar; filters Status and Discount only (Salesman, Counterparty, Date and Sort go).
- Sidebar: **Purchase Management → Estimates** (received) and **Sales Management → Estimates** (sent), each opening the list on its side.

**Done (2026-12-15)**: `components/features/estimates/warehouse-estimate-list.tsx`.
- `/dashboard/estimates` (Sales Management → Estimates) lists sent estimates with Create Estimate; `/dashboard/estimates/received` (new Purchase Management → Estimates) lists received ones. The All/Sent/Received tabs are gone.
- The Customers page's search panel with only Status (per side: sent shows all statuses, received only Waiting/Accept/Reject/Convert) and Discount (Above 5%, 10%+). No date range (shows all dates), no sort (latest first), no Export, no KPIs. 30 rows a page.
- Columns unchanged: ID, Name, Item, Amount, Status. The detail's Back goes to the list on its side.

### Phase 5: Retailer estimates
- **Purchase Management → Estimates** in the retailer dashboard: the list and detail of estimates received from wholesalers.
- **Accept** converts it into an order straight away; **Reject** marks it rejected. Both end the estimate.
- The storefront Account → Estimates page stops being the retailer's place for these.

**Done (2026-12-15)**:
- Shop dashboard `/dashboard/estimates` (list: search by ID or wholesaler, Status Waiting/Reject/Convert and Discount filters; columns ID, Name = wholesaler, Item, Amount, Status) and `/dashboard/estimates/[id]` (`retailer-estimate-detail.tsx`: Estimate Info header with Order Reference, Product Breakdown, Subtotal/Discount/VAT/Amount, attachment and note).
- Accept (confirm dialog) calls `customer.convertEstimateToOrder` with no extra input, so the order ships to the shop's own address, and opens the new purchase order. Reject (confirm dialog) calls the new `customer.rejectEstimate`.
- `helpers/estimate-receiver.ts`: buyers now also see estimates they rejected (rejected with a `sentAt`); one the seller rejected before sending stays hidden. The wholesaler's received estimates get Reject too (`warehouseEstimate.rejectReceivedEstimate`).
- Sidebar: Purchase Management → Estimates, between Purchase Orders and Order Tracking, gated by the Purchase Orders permission. `/account/estimates` and `/account/estimates/[id]` redirect to the dashboard, and the account overview card links there.

## Open questions

1. **VAT / Tax**: the document's Create form has a VAT/Tax input, but in the meeting VAT was dropped from the estimate. Keep it on Create and show it on the detail only when above ৳0?
2. **Rate**: the document shows Rate as an input. Prefill it from the New/Exchange price and allow editing? A lower rate is a hidden discount that skips the 5% approval, so the default here is prefilled and read-only.
3. **Non-LPG naming**: keep "Product - Brand" for non-LPG products (the 2026-12-13 rule)?
4. **One customer per estimate**: the document has one Payee, so sending one estimate to several customers at once goes away on the wholesaler side.
