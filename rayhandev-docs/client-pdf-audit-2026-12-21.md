# Client PDFs vs what we built (2026-12-21)

Read-only check of three client PDFs against the code. Screens were judged from code, not opened in a browser, except where noted.

- **Rules PDF**: `Downloads/mobile view in seperate page.pdf` (order edit, cancel and return rules; the file name is misleading).
- **return.pdf**: the Create Return form.
- **POS.pdf**: the POS layout, desktop and phone.

Done today before this check: the seller's "Cancel Order" button on the wholesaler Invoicing page was removed (the client crossed it out; the rules PDF has one seller action, from the invoice). The retailer's "Order Cancel" was renamed "Cancel Invoice".

## 1. Rules PDF

### Missing or different
1. **Edit is narrower than asked.** The PDF: the buyer can change products, raise or lower quantities and update order info while Pending. Ours: quantities can only change, or a line can drop to 0. Products can't be added or swapped, and info can't be edited (`shop-owner.ts:3022-3080`, `purchase-order-dialogs.tsx:189-260`).
2. **Refund and Balance Adjust do the same thing.** Both take the amount off what the buyer still owes. Neither records a payout or credits a balance. A leftover refund is only a note, "pay from Finance" (`buyer-return-requests.ts:1185-1260`). The label reads "Adjust", not "Balance Adjust".
3. **The seller's Return list shows requests before Accept + Collect.** The PDF says a request joins the Return list only after Accept and Collect. Ours lists Pending, Accepted, Rejected and Cancelled requests, and adds an amber "Pending retailer return requests" box (`owner-returns.ts:23-36`, `owner-returns-page.tsx:172-193`).
4. **A settled return still reads "Collected".** Refund or Adjust doesn't change the status (`buyer-return-requests.ts:1252-1262`).
5. **"Customer can cancel at any time".** Ours refuses once any invoice is delivered, and sends the buyer to Create Return (`shop-owner.ts:2884-2889`). This is our rule, not the PDF's.
6. **Seller cancel.** The PDF allows it when the customer doesn't receive or respond. Ours allows any undelivered invoice. Wording: ours reads "Cancel Invoice", the PDF reads "Cancel Order / Invoice".

### Added by us (not in the PDF)
- Seller **Reject** on a pending order ("Rejected" on both sides), and seller **edit** of a pending order's items.
- Seller sees a buyer's before-Accept cancel as "Cancelled" in Order Management. The PDF says it has "no effect on supplier side"; that line is ambiguous.
- Seller Order Management status filter: "Rejected" matches all cancelled orders, and there is no "Cancel Order" option (`order-management/page.tsx:71`).
- On return requests: buyer can withdraw a pending request ("Cancelled"); seller can Reject; seller can lower quantities before accepting; the settlement can be less than the return value.
- A manual return can only come from a delivered invoice or order. "No reference" lists only suppliers with a delivered invoice.

### Matches
Edit only while Pending; cancel before Accept = Cancelled, no return; cancel after Accept = Cancel Order on both sides, no return; customer cancel after invoice = Cancel Order on both sides, return on the seller's side only; seller cancel from the invoice goes to the seller's Return list as Cancel Order; manual return from Invoice / Order / No reference; Pending until Accept, stock moves on Collect; Refund or Adjust only after Collect; nothing owed on a cancelled order.

## 2. return.pdf (Create Return form)

The PDF: "← Create Return" with Amount on the right; Name* (search customer), Date; Return Ref*, Reason*; Item Entry (desktop: SKU | Product | Variant | Order | Return; phone: Product (code) | Variant | Returned with "Ordered - 5" under it); seller only: "+ Select product" with trash; Note (50 characters) and attachment (PDF or photo, max 10 MB); Subtotal; seller only: Subtotal, Adjust [refund/Adjust] [0], Amount; Cancel, Save Draft, Confirm.

### Missing or different
1. **Name** is read-only, filled from the picked invoice, not a customer search. The seller form calls it "Customer".
2. **Date** can't be edited (shows the invoice date); the seller form has no Date.
3. **No required asterisks** on Name, Return Ref and Reason.
4. **Seller "+ Select product" / trash row** doesn't exist; the seller can only lower quantities.
5. **Seller can't see the buyer's attachment**, only the note.
6. **Phone item rows**: no "Item Entry" heading or column header; seller phone rows have no "Ordered - N" under the box.
7. **"Ordered" column** shows what can still be returned, and is titled "Ordered" (PDF: "Order").
8. **Seller Adjust block** shows only after Collect. In the PDF the box starts at 0 and Amount = Subtotal; ours pre-fills the full total and Amount = what is typed.
9. **Footer**: the buyer has "Back", not "Cancel"; a Draft has no delete button (the API supports it). The seller form has no Cancel / Save Draft / Confirm (it has Accept / Reject / Collect, from the rules PDF).

### Added by us
- Seller list amber "Pending retailer return requests" box.
- Return View extras: phone number under Name, Discount / VAT / Delivery / Other charge rows, refund note, View Invoice button.
- Phone Return list uses coloured icon chips for status; desktop status text is red or amber. Against the plain-status rule.
- "Return from" selector and Accept / Collect steps are **not** extras: the rules PDF asks for them.

### Earlier review list (15 issues in docs/client-review-2026-12-20-returns.md)
Fixed: 1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13 (footer still says "Back"), 15. Partly: 7 (seller stock movement row not written), 9 (no screen for editing a pending order), 14 (phone chips still coloured).

## 3. POS.pdf

### Missing or different
1. **Top bar**: EN/BN switch, "Cart Notification" and bell (desktop and phone). App shell, not the POS screen.
2. **Phone bottom bar** (home / + / menu): not in the app.
3. **"Clear" on Order details**: the PDF has two Clears (Order details and Current sale); we have one, shown only with items in the cart.
4. **Fourth "Product" dropdown**: the PDF's filters are Gas / LPG / Sub-category / Product. We follow the meeting rule (Type, Category, Sub category only). PDF and meeting disagree: ask the client.
5. **Customer due**: the PDF puts "850.00 Due" to the right of the customer field. Ours is a strip under it with "This customer has a due" / "No due" text. Page 3: "After select a customer (show due /alart)".
6. **Reference field**: always shown in the PDF; ours only for Bank and Online. (Paid and Outstanding Balance are left out on purpose: paid in full.)
7. **Text format**: PDF "12 KG" and "BDT 1,600.00"; ours "12KG" and "৳".

### Added by us
- Add-customer button and "Add POS Customer" dialog.
- Wholesaler "Paid into" account picker (needed for Finance).
- Cancel (X) on held-sale chips; "Clear filters"; "Offer: name" line under Discount; desktop search box (the PDF has search on phone only); count beside "Available Stock".
- Search still matches a hidden SKU (never shown).

### Matches
Header (POS, cashier, N held, Total Amount); phone filters behind a toggle, 2-column grid; held-sale chips; New / Exchange cards with size and price; cart line with Product ID and qty; customer field placeholder; Sub-total / Discount / VAT / Delivery switch / Total; Cash / Online / Bank with Cash default; Hold and Complete sale; no due; no manual discount or VAT; cart doesn't scroll on its own; wholesaler uses the same screen; no SKU shown; A4 invoice after a sale.
