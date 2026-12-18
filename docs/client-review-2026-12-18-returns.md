# Returns per the 2026-12-18 meeting (items 18–21)

Source: the 2026-12-18 meeting with Rony, from "আপনার এখানে রিটার্ন আছে" to "এটাকে কারেকশন করতে হবে", plus the user's decisions on 2026-12-18.

## What was asked

- **Owner does every action himself.** Keep the delivery man's return flow. The owner can also complete or cancel an invoice without a rider, the way an estimate works without a salesman. (The user corrected the meeting's "disconnect from the delivery man": nothing is removed.)
- **Return under Sales Management and Purchase Management**, for wholesalers and retailers. Purchase Management becomes Estimate · Order · Return.
- **Returns are listed per invoice.** A return's detail uses the Purchase Order detail layout.
- **Invoicing page:** "Complete Pickup" moves under Order Tracking, beside two buttons, **Order Complete** and **Order Cancel**. Cancelling after invoicing makes a full return of that invoice.

## The user's rules (2026-12-18)

1. **Order Cancel** on an undelivered invoice: its stock goes back to the seller, its amount comes off the customer's due, and its units count as **returned and closed**. They are not offered for invoicing again; to resend, make a new order.
2. **Order Complete**: a self-pickup invoice still needs the customer's pickup code. An internal-delivery invoice can be completed by the owner directly, with no rider and no code.
3. **Purchase Management → Return** is view-only for the buyer. Only the seller (or its rider) creates returns.

## How it works today (checked 2026-12-18)

- `order_return` (one row per order, items as JSON) is written only by the rider's `returns.submit`. Approving or rejecting is admin-only. No rows exist in the database.
- The wholesaler's **Returns** page (under Delivery) lists orders whose status is `returned`, from the delivery flow.
- Stock is reserved per order when the seller accepts it, and consumed only once the whole order is delivered (`consumeB2bOrderReservations`, called by `syncOrderFromDeliveredInvoice`).
- "Fully delivered" means every line's `deliveredQty` reaches its accepted quantity. A returned invoice would block that forever, so lines need a returned count.
- The rider completes a delivery by marking the link and the invoice delivered, then running `syncOrderFromDeliveredInvoice` (not received for b2b: the buyer receives from its Purchase Order).

## Phases

### Phase 1: owner actions on an invoice (wholesaler, API) — done 82d68323
- Migration 0113: `order_item.returned_qty` (default 0) and `order_return.invoice_id` (nullable, references the invoice).
- Order completion counts returned units: "settled" = delivered + returned covers each line. Stock consumed and Exchange empties credited only for delivered units. Nothing delivered and everything returned leaves the order `returned`.
- `cancelInvoice` (owner): undelivered invoice → full return. Releases that invoice's reserved stock (and dispatched cartons), adds its units to `returned_qty`, writes an `order_return` row (processed, by the owner), marks the invoice and any rider link `returned`, takes its open due off the order.
- `completeInvoice` (owner): an undelivered, non-pickup invoice → delivered, as the rider would (rider link closed if there is one).

### Phase 2: Invoicing page (wholesaler) — done 82d68323
- An "Order Tracking" panel lists each invoice still out, with **Order Complete** (the pickup code box for self pickup) and **Order Cancel** (asks for a reason, then confirms).
- The old standalone "Complete Self Pickup" panel moves into it.

### Phase 3: Return pages (wholesaler) — done 45203b97 (5 columns 41950353)
- Sales Management → **Return**: the seller's returns, one row per invoice (Return ID / Invoice, Customer, Items, Amount, Status), PO-style detail.
- Purchase Management → **Return**: the buyer's returns on its purchases, view only. Purchase Management reads Estimate · Order · Return.
- The rider's Returns page under Delivery stays.

### Phase 4: retailer — done 8b5480d3
- The same owner actions on the retailer's own invoices to consumers, and both Return pages in the retailer portal.
- The retailer has no per-order Invoicing page: Order Complete / Order Cancel live in the Dispatch Orders modal ("Complete / Cancel", or "Complete Pickup" for self pickup). A delivery invoice is completed with the Exchange-empties and payment form, no rider; self pickup keeps its code.
- Sales → Returns needs the Sales permission, Purchase Management → Returns the Purchase Orders permission (menu and API).

## Not in scope
- Finance entries for returns or refunds (client: Finance later). A refund owed on a paid invoice is recorded on the return, not paid out.
