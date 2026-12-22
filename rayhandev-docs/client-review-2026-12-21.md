# Client review 2026-12-21 (Rony)

Every request in the transcript, checked against the code at 568725fe (code reading only, nothing was run in the browser).
"W" = wholesaler, "R" = retailer. Sizes: XS, S, M, L. Small ones first.

Client files used, all in Downloads: `Check out.pdf`, `Daybook.pdf` (both from 2026-12-21), `POS.pdf`, `return.pdf`.

## A. Small changes (can start now)

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 1 | W Sales | Replace the **Type** column with **Items** (number of items in the invoice) | Columns: Invoice, Customer, Type, Total, Action (`warehouse/.../sales/page.tsx:407-439`). The API already returns `itemCount` | XS |
| 2 | POS, phone (W + R) | Held sales in **one row**, swipe left and right. Never two rows | Two-column grid that grows downwards (`features/pos/owner-pos-screen.tsx:679-717`) | XS |
| 3 | POS, phone (W + R) | Show at most **4 product cards** (2 rows of 2), swipe sideways for the rest, so one selected product is visible without scrolling | Two-column grid with every product, then the cart below (`owner-pos-screen.tsx:744`) | S |
| 4 | POS (W + R) | Bring back **Paid** beside Reference, with **Outstanding Balance** under it, as in `POS.pdf`. Customer gives 4,000 on 3,046.50: Outstanding shows the **negative** amount, which is the change to give back | Only Reference. The Paid box and Outstanding Balance were removed on 2026-12-20 as "always paid in full" (`owner-pos-screen.tsx:288`) | S |
| 5 | Sidebar (W + R) | No POS in the sidebar. **Quick Entry** in Daybook links to POS | POS is in both sidebars (`shop-owner-sidebar.tsx:186`, `warehouse-sidebar.tsx:213`). Quick Entry has no POS link; W "Sale (POS)" opens a sale dialog instead (`daybook-kpi-page.tsx:422`) | XS |
| 6 | All lists (W + R) | **30 rows** per page | 30 on Purchase Orders, W Orders, Customers, Suppliers, Estimates, Catalog. **20** on W Sales, R Sales, R Order List, Invoicing, delivery, damage, stock and carton pages. **10** on Products, Pricing, Sales Team, Support. **25** on Stock Overview | S |
| 7 | Purchase Orders (W + R) | On a phone the search result is hidden below the overview. Hide the overview on a phone while the search has text; it stays on desktop and when not searching (user, 2026-12-22) | Five metrics, a chart and three buttons always sit between the filters and the list (`purchase-order-list-view.tsx:163-179`) | XS |
| 8 | R Order List (consumer orders) | No KPI. Same filters and footer as W Orders. 30 per page | 4 KPI cards (three of them count only the current page), one status filter, 20 per page (`shop/.../incoming-orders/page.tsx:50-131`) | S |
| 9 | R Sales | No KPI. Same filters and footer as W Sales. 30 per page | 4 KPI cards, own filter set, 20 per page; online sales cannot be opened (`shop/.../sales/page.tsx:105, 412-505, 586`) | S |
| 10 | Create Return | Only the **Invoice** option. Remove **Order** | Three choices: Invoice, Order, No reference (`buyer-create-return-form.tsx:169-173`) | XS |
| 11 | W store seen by a retailer | Do not show stock numbers or the red/amber stock colours | "{n} in stock" pill on every card (`warehouse-product-card.tsx:257-262`) | XS |
| 12 | My Store + R Follow | Follow cards need the store's picture. My Store gets a **camera icon** to add or change it | Follow already shows the store photo first, then product photos, then a letter (`warehouse-follow.ts:159`). Wholesalers have nowhere to upload one | S |
| 13 | Daybook → Bill | Account Name list does not open properly (Rony asked for this before). Supplier list should include the online suppliers | List is cut off inside a scrolling box and prefilled "Furniture" (`daybook-bill-dialog.tsx:694, 837-893`). Suppliers are manual ones plus 4 demo names (`daybook-bill-payees.ts:25-30`) | S |
| 14 | Finance → Categories | Add **Bank Account** and **Online Banking / Online Payment** next to Cash on Hand | Not created by default. Only named banks and bKash, Nagad, Rocket (`accounting-defaults.ts:245-290`) | S |

## B. Medium changes

Items 15–23 built 2026-12-22, before/after in [changes-2026-12-22-part-2](changes-2026-12-22-part-2/README.md). A real retailer order was tested (ORD-261222-00001). Consumer orders, invoices, bills and POS sales are still to be tested. Item 29 is partly done too: W Transactions, History and Trial Balance now have pages.

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 15 | POS + checkouts | Turning Delivery on fills in the cost **from the products** (cost per unit × quantity, added up). The seller can still type over it in POS | The product's delivery cost and method are saved but never used in any charge. POS cost is typed by hand | M |
| 16 | Cart: R buying from W, consumer buying from R, POS | One look for all three, the POS line: name, size, product ID, quantity, rate. In the two store carts, **New/Exchange** and **size** are dropdowns | Two separate carts, neither like the POS. No product ID, size cannot be changed. New/Exchange can be changed only in the W store cart (`w/[slug]/page.tsx:887-1013`, `components/layout/cart-item.tsx`) | M |
| 17 | R buying from W | **Check Out** opens a new page, as for consumers | The order is completed inside the cart drawer. An unused page exists behind `?checkout=1`, and it mishandles Exchange lines | M |
| 18 | Checkout page (consumer and R → W) | Follow `Check out.pdf`: see the list below | Different sections and order. Has City, Area, saved address, partial payment, bKash/Nagad, invoice name/phone/email | M |
| 19 | R buying from W | Can order **even when stock is 0** | Zero-stock products are hidden from the store, + is disabled, and the server refuses the order (`warehouse.ts:455`, `shop-owner.ts:9126`). Accept and Invoicing also rely on reserved stock | M |
| 20 | R consumer orders | Create the **invoice from the order detail**. No separate invoicing list. One invoice per order. It reaches Sales only after delivery is complete | One invoice per order and "Sales after delivery" already work. The invoice is made on Dispatch Orders, not on the order (`incoming-orders/[id]/page.tsx`). Order Complete and Cancel Invoice also live in that Dispatch window, so they must move too | M |
| 21 | Finance → Categories | No account twice (Cash on Hand, Supplier Advance) | Shared default accounts and the owner's own copies are both listed. Several flows create a copy with a different code (`finance.ts:368-395, 1598-1637, 2181`). Needs a code fix **and** a cleanup of live data | M |
| 22 | Daybook Bill → Cash on Hand | A 500 bill paid from Cash on Hand must show in Cash on Hand history | The bill is always saved as **due**, so it only reaches Accounts Payable; the chosen account is dropped (`daybook-bill-dialog.tsx:186-202`). History also skips the shared Cash on Hand account (`finance.ts:3134-3144`). W History has no page at all | M |
| 23 | POS → Finance | Cash, Bank and Online post to those three accounts and show in Transactions and History | W POS posts to Finance. R POS posts nothing. | M |

`Check out.pdf`, for items 16–18:
- Top: Continue shopping, then **DIRECT ORDER - store name (User ID)**. An order from the Products tab (open order) shows no store name.
- Cart: Current sale, Clear, "3 lines · 3 units", lines, Subtotal, Discount, VAT, Delivery on/off, Total, Check Out.
- Checkout left: Full name, Phone, Street address, Note, map with Use GPS, Promotion code, Payment method (Pay now / Pay later / COD). Cash, Bank or Online pay opens only for Pay now. Then Payment ref.
- Checkout right: same lines with a remove button, Subtotal, Discount, VAT, Delivery on/off, Total, Paid, Due, Place order.
- No City and no Area. Delivery off = the buyer collects it, no charge.

## C. Large pieces (plan separately)

Items 24–26 built 2026-12-22, before/after in [changes-2026-12-22-daybook](changes-2026-12-22-daybook/README.md). Migration 0123 (Close Day) is applied. EN/BN is left out until item 27.

| # | What | Notes |
|---|------|-------|
| 24 | **Daybook with real data** | Today the page is mostly fixed demo numbers ("Ratul Store", 45,000) plus entries kept in the browser. Notifications must list every outside action (order, cancel, return). Transactions must list every financial entry |
| 25 | **Daybook phone layout** (`Daybook.pdf`) | Order: title with Refresh and staff count, Quick Entry, Order / Financial Position / Sales / Purchase, Notification, Transaction, Stock Alert (Low, Expiry), Validation Check, day summary, Cash Check, Close Day. The layout alone is S–M; best done with 24. The PDF also says a Close Day difference goes to Other expenses → Discrepancy |
| 26 | **Header and phone bar** | Bell and EN/BN on every page. Phone bar at the bottom: Home, + (opens POS), Menu. The header is empty today (`site-header.tsx`). The bar alone is S; the bell needs a notification store, which does not exist |
| 27 | **Bangla / English for the whole system** | No translation setup exists. The Daybook badge is only text |
| 28 | **Google Maps** for picking the location | Works now with free OpenStreetMap. Rony says Google is a must; it needs a paid Google key |
| 29 | **W Finance same as R Finance** | W Transactions is "Coming Soon"; W Ledger/History, Income, Receivable and Trial Balance links have no page |

## Checked, no change needed
- Purchase Management itself: fine apart from item 7.
- Cart icon: stays only on store pages (Rony: "keep it as it is").
- Full notifications page: Rony said later.
- Consumer view of the R store, offers: the code already shows "Save N%" and the old price. Shorno XYZ showed none in the meeting, probably because it had no offer that fits those cards or production was behind. Check it live. The consumer **Products tab** shows no offers.

## Conflicts with earlier decisions
- Item 4 reverses the 2026-12-20 decision to remove the Paid box. There is still no due in POS.
- Item 10 reverses the client's own rules document (return by invoice, by order, or with no reference) and the order and no-reference returns built on 2026-12-21.

## Needed from the client or Shorno
1. ~~Two return pictures from WhatsApp.~~ Received 2026-12-22: no "Return from" box, and no blank page before an invoice is picked. Both done.
2. **Rony's screenshot after placing an order** from W: a different screen opened for them. We send the retailer to Purchase Orders. Not on the list until we see it.
3. The **"doc" Rony mentioned for R Order List and Sales columns**. Without it, use the W columns.
4. **Google Maps key** with billing. For item 28.

## Open questions
- Item 4: if Paid is left empty, treat the sale as paid in full? (Suggested: yes. Paid below the total cannot be completed.)
- Item 7: done on the other list pages too (user, 2026-12-22): number cards hide on a phone while searching, always show on desktop.
- Item 10: does "only invoice" also remove No reference? (Transcript says yes.)
- Item 12: one store picture for Follow and My Store (suggested), or a separate wide cover too?
- Item 14: Online Banking or Online Payment as the name? Rony said both.
- Item 15: products have nine delivery methods (per unit, per order, per KG, area...). Rony said count per unit for now. What about products set to another method? (Built: Per KG counts weight; Fixed Per Order and Area Based are charged once; Free is 0; the rest count units.)
- Item 20: does the Dispatch Orders page go away? (Built: yes, its link opens the Order List.)
- Open orders: Rony said the radius is 5 km; the code uses 10 km.
