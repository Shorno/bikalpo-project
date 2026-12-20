# Buyer-created returns (client docs, 2026-12-20)

Sources: the client's `return.pdf` (Create Return form) and "mobile view in seperate page.pdf" (business rules for order edit, cancel and manual returns), both given on 2026-12-20. This is item 22 of `rayhandev-docs/client-review-2026-12-20.md`.

## What changes from 2026-12-18

The 2026-12-18 plan (`docs/client-review-2026-12-18-returns.md`) made the buyer's Purchase Management → Return view-only. The client now wants the **buyer to create a return request**, and the **seller approves it**. Seller-side cancels (Order Cancel on an invoice) stay as they are.

## Decisions (user, 2026-12-20)

1. **Retailer → wholesaler first.** Consumer → retailer and wholesaler → its own supplier come later.
2. **From one invoice only for now.** The doc's "from an order" and "with no reference" returns come later.
3. **The seller-only parts are hidden from the buyer**: "+ Select product" and the Adjust block (Refund / Adjust, amount, final Amount).
4. **Accept and Collect are two steps.** Nothing changes stock or money until the seller marks the goods Collected.
5. **The retailer's own stock goes down on Collect.**
6. **Return Ref is filled in with the return ID**, and the buyer can change it.

## The flow

1. **Buyer creates** (Purchase Management → Return → Create Return): picks a delivered invoice, types a return qty per line (blank = 0), reason, note, attachment. **Save Draft** keeps it editable. **Confirm** sends it: status **Pending** on both sides.
2. **Seller accepts or rejects** (Sales Management → Return): opens the same form with the seller-only parts. Can lower a qty before accepting. **Reject** needs a reason and ends it.
3. **Seller collects**: marks the goods received. Then:
   - seller stock goes back up, the retailer's stock goes down;
   - the invoice lines' `returned_qty` goes up;
   - the return joins the main Return list as **Collected**.
4. **Seller settles** with the Adjust block:
   - **Adjust**: the amount comes off the buyer's due on that invoice (a paid invoice leaves credit noted on the return);
   - **Refund**: recorded on the return only (Finance is not built yet, as on 2026-12-18).

Statuses: Draft → Pending → Accepted → Collected, or Rejected. A buyer can cancel their own Draft or Pending request.

## The form (from `return.pdf`)

- Header: ← Create Return, **Amount** at the top right.
- Name (filled from the invoice: the seller for the buyer, the customer for the seller) · Date.
- Return Ref\* · Reason\* (dropdown: Damaged, Wrong item, Expired, Other).
- **Item Entry, desktop**: Product ID · Product · Variant · Ordered · Return [box]. (The mockup says SKU; we use the Product ID, never SKU.)
- **Item Entry, phone**: product name with the Product ID under it · variant · Return box with "Ordered – 5" under it.
- Seller only: "+ Select product" (later, with no-reference returns).
- Note (50 characters) · Attachment (PDF or photo, max 10 MB).
- Subtotal.
- Seller only: Subtotal, Adjust [Refund / Adjust] [amount], Amount.
- Buttons: Cancel · Save Draft · Confirm (seller: Reject · Accept, then Collect).

"Ordered" shows what can still be returned on that invoice: delivered qty minus units already returned or in an open request. The Return box can't go above it.

## Phases

### Phase 1: data and API
- Migration 0115 (additive):
  - `return_status`: add `draft`, `collected`. Mapping: pending = sent, approved = accepted, processed = older rider and owner-cancel returns (unchanged).
  - `order_return`: `return_ref`, `settlement` (`refund` | `adjust`), `settlement_amount`, `collected_at`, `collected_by`, `requested_by_buyer` (boolean).
  - Return items JSON: add `variantId` and `productCode`.
- Buyer API: `returnableInvoice` (lines with returnable qty), `saveDraft`, `submit`, `cancelRequest`, `myRequests`.
- Seller API: `accept` (with qty edits), `reject`, `collect` (seller stock up, buyer stock down, `returned_qty` up), `settle`.
- Check first how the retailer's stock from a wholesaler purchase is stored, so Collect can reduce it.

### Phase 2: retailer Create Return
- Purchase Management → Return: a **Create Return** button; an invoice picker (delivered invoices from wholesalers); the form above, desktop and phone.
- The Return list shows the buyer's requests with their status; a Draft opens back in the form, a sent one opens read-only.
- Optional: a "Return" button on a delivered purchase order, opening the form with that invoice picked.

### Phase 3: wholesaler approval
- Sales Management → Return: Pending requests at the top; the same form with the seller-only parts; Reject / Accept, then Collect, then the Adjust block.
- The Return list (max 5 columns) shows every status.

### Phase 4: cancel rules from the second file
- **Buyer cancels after invoice**: allowed (refused today). It works like the seller's Order Cancel: status "Cancel Order" on both sides, a return on the **seller's** Return list only.
- **Status wording**: a cancel after Accept reads "Cancel Order" on both sides; a cancel before Accept stays "Cancelled".
- **Buyer edits before Accept**: change products and quantities while the order is Pending; locked once the seller accepts.

### Later
- Returns from an order, and with no reference (seller's "+ Select product").
- Consumer → retailer and wholesaler → supplier returns.
- Real refunds through Finance.

## Already in place (no change)

- Seller's Order Cancel on an undelivered invoice → full return on the seller's Return list (2026-12-18, Phases 1–4).
- Buyer cancel before invoice (`customer.cancelOrder`).
- `order_return` per invoice with RET-YYMMDD-NNNNN numbers, and both Return pages.
