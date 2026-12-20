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

## Review of the Cursor build (2026-12-20)

Commits reviewed: d60122d4 (Phase 1), 6573b1da (Phase 2), b51eb17a (Phase 3), b874323e (Phase 4). Fix the items below in order; 1–6 must be fixed before anyone uses this. Run `npx tsc --noEmit -p .` in `packages/api` and `apps/web` before each commit: it catches items 1 and 2.

Migration 0115 was **not applied** to the database; it was applied on 2026-12-20 during this review (return_status now has draft and collected; the 6 new columns exist).

### Must fix

1. **Fixed (Claude, 2026-12-20): invoices are now loaded by `orderId` in all three places.** Was: **`order` has no `invoices` relation, so these queries crash** (drizzle "undefined is not an object (evaluating 'relation.referencedTable')", seen as a 500 on Create Return):
   - `services/buyer-return-requests.ts:189` `listBuyerReturnableInvoices` → the invoice picker on Create Return is always empty.
   - `routers/shop-owner.ts:2864` `cancelPurchaseOrder` → **every buyer cancel now fails, including the plain cancel before invoice that worked before.** This is a regression.
   - `services/invoice-owner-actions.ts:219` `buyerCancelInvoicedPurchaseOrder`.
   Fix: query `invoice` by `orderId` separately (as `loadBuyerInvoice` does), or add `invoices: many(invoice)` to `orderRelations` in `packages/db/src/schema/order.ts` (check the `invoice` relations for a matching `one(order)`).
2. **Fixed (Claude, 2026-12-20): `SaveBuyerReturnDraftInput` is a plain type with optional keys.** Was: **Type error** `routers/shop-owner.ts:7848` and `:7880`: `SaveBuyerReturnDraftInput` makes `notes`, `attachments`, `returnId`, `returnRef` required. Declare the type with optional keys instead of `typeof saveInputShape`.
3. **A return blocks itself.** `getBuyerReturnableInvoice` (`buyer-return-requests.ts:244`) counts open returns (draft, pending, approved) including the one being edited, and never passes `skipReturnId`. So:
   - Save Draft then Confirm fails when the draft holds more than half of what can be returned;
   - the seller can't **Accept** a request that asks for everything ("can't return more than 0").
   Fix: pass the return's own id as `skipReturnId` in `saveBuyerReturnDraft` (when `returnId` is set), `acceptBuyerReturnRequest`, and when showing an existing return.
4. **Returnable qty is per order line, not per invoice, and uses `order_item.returned_qty`.** `returned_qty` also holds units from an owner **Order Cancel** of an undelivered invoice (2026-12-18), which were never delivered. Effects:
   - order of 10, invoice A (5) delivered, invoice B (5) cancelled → returned_qty 5, delivered 5 → A shows 0 returnable;
   - two delivered invoices of 5 each: after returning 5 on A, A still shows 5 returnable (cap is order-wide).
   Fix: returnable on an invoice line = invoice line qty − Σ qty of this order item in buyer returns **on this invoice** that are open or collected (excluding the return being edited). Don't use `returned_qty` for this.
5. **Collect must not add to `order_item.returned_qty`** (`collectBuyerReturnRequest`). That column means "cancelled before delivery" and is read by:
   - `routers/helpers/invoice-fulfillment.ts:67` → delivering a later invoice of the same order fails ("delivered + returned > qty");
   - `routers/helpers/b2b-inventory-movement.ts:563` → fewer reserved units consumed, leaving stock reserved forever;
   - `routers/helpers/empty-pack-stock.ts:20` → fewer empty cylinders credited.
   The collected return rows already record what came back; read those where needed.
6. **Settle can run twice.** The page hides the button once settled, but `settleBuyerReturnRequest` doesn't check `row.settlement`, so a double click or retry takes the amount off the due twice. Refuse when `settlement` is already set, and update with `WHERE settlement IS NULL`.

### Should fix

7. **Stock units on Collect.** The seller's `inventory.availableQty` and the buyer's are increased/decreased by the sale qty. Elsewhere stock uses `order_item.inventory_qty` (base units, e.g. pieces when sold in cartons; see `consumeB2bOrderReservations`). Convert with `inventoryQty / quantity` per line, and write a stock movement for the seller too (only the buyer's movement is logged).
8. **Buyer cancel after invoice** (`buyerCancelInvoicedPurchaseOrder`):
   - reserved stock for units **not yet invoiced** (partially invoiced orders) is never released; call `releaseB2bOrderReservations` for the remainder;
   - an order with every invoice delivered but units still to invoice can't be cancelled at all;
   - the order's status becomes `cancelled`; "Cancel Order" is only in the event log. The plan asks for "Cancel Order" on both sides after Accept: show that label wherever a purchase/sales order's status is shown (order `cancelled` with an `acceptedAt`/invoices → "Cancel Order").
9. **Phase 4 has no screens:** no reason box for cancel after invoice, and no UI for `editPendingPurchaseOrder`. The client doc also allows changing products while Pending; the API only edits quantities (fine for now, but say so on the page).
10. **Buyer's Purchase Return list shows supplier-side cancels.** The client doc: a cancel after invoice goes to the **seller's** Return list only, not the customer's. The buyer list should show only the buyer's own requests (`requested_by_buyer = true`).
11. **Seller's Sales Return list shows the buyer's drafts.** Hide `draft` rows on the seller side; a draft is private to the buyer until Confirm.
12. **Attachment:** the page says "PDF or photo, max 10 MB" but uses `ImageUploader` (images only, 5 MB). Use the PDF-capable uploader from the estimate entry (`features/estimates/warehouse-estimate-entry.tsx`) with 10 MB.

### Small

13. Create Return header shows "Create Return" twice and has no ← back (client form: "← Create Return", Amount at the right). Back = browser back, as elsewhere.
14. Status pills on the Return lists (green "Returned") go against the plain list style (memory: no pastel pills; plain text status).
15. A buyer cancelling a Pending request sets status `rejected` with "Cancelled by buyer"; show it as "Cancelled" in both lists so the seller doesn't read it as their own rejection.

### Not yet checked in the browser
- The seller's approval form (Phase 3) and the full flow (create → accept → collect → settle): blocked by item 1, and it writes real returns and stock on the shared production database. Test on a throwaway order once 1–6 are fixed, with the user's OK.
