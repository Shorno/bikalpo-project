# Order Management and Invoicing per the 2026-12-14 meeting

Source: the 2026-12-14 meeting transcript. The orders and invoicing part runs from "ইনভয়েসিং— হোলসেলার থেকে ইনভয়েসিংয়ে আসেন" to "এটা গেল আমাদের অর্ডার আর ইনভয়েস— দুইটা পেইজ". Rony (Speaker 2) reviewed the wholesaler portal live. No written document was shared for this part.

Scope: the **wholesaler** portal. The retailer's own Dispatch Orders page (its sales to consumers) was not discussed (see Open questions).

## How the flow is meant to work

1. A retailer's order arrives in **Order Management → Orders**. The wholesaler opens it and **accepts** a quantity per line, e.g. 50 requested, 40 accepted. This already exists: the Approved Qty box shows the current stock as faded text until the seller types.
2. The accepted order moves to **Invoicing** (today's "Dispatch Orders"). The wholesaler opens the order there and **types how many of each line to invoice now**. The box shows the current stock as faded text. You don't have to invoice everything at once.
3. Each invoice is one delivery. Several invoices for one order are already supported (the Order Invoice List). Rony: "invoice is after acceptance, delivery after invoice; those already exist".
4. Until every accepted unit is invoiced, the order reads **Partial** at the Invoiced step, everywhere its detail appears. The retailer sees it in their Purchase Order detail. **Delivered has no partial state.** The retailer counts deliveries themselves; the system doesn't show ordered vs delivered.

Rony's worked example for the invoicing table:

| Moment | Accepted | Invoice box | Remaining |
|---|---|---|---|
| Order accepted, nothing invoiced yet | 40 | faded **60** (stock) | **40** |
| Typing 20 in the box | 40 | 20 | **20** |
| Coming back later to invoice the rest | 40 | faded stock | **20** |

## What the meeting asked for

### Order Management → Orders: order detail (`order-management/[id]`)
Rony: "Your order detail is fine. The only mistake is there's no such thing as 'Invoice Processing'."
- **Remove the "Invoice Progress" panel** (Requested / Approved / Invoiced / Remaining). That's the panel he called "Invoice Processing". Invoicing quantities belong to the Invoicing page.
- **Remove "Order Tracking" from its current position**, between the panels and the action buttons ("Order tracking won't be in that position; remove it from there").
- **Item table: the last column "Subtotal" is wrong.** It should read **Value**, as on the Purchase Order detail ("here it will be Value… or you can remove that column entirely").
- **Discount / VAT / Delivery Charge / Other Charge editor:** the %/৳ switch and the input sit on a second line under each label. They must sit **on the same line, beside the label** ("they sit in front of the discount content, not below; the frame isn't right").
- Kept: Order Information, the item table otherwise, Note, Payment Summary, the actions and the Order Invoice List.

### Invoicing list (today `dispatch-orders`)
- **Rename "Dispatch Orders" to just "Invoicing"** in the sidebar and the page title. He refused "Invoicing Orders".
- **Remove the KPI cards** at the top ("they aren't useful; remove them for now").
- **Keep the filters and the row icons as they are.** The Ready / Partial / Invoiced tabs stay.
- **Columns:** **ID No · Customer · Location · Item · Amount · Status**. ID No is the **order ID**, not an invoice ID ("of course order ID"). Location is today's Area.
- **Mobile:** six columns don't fit, so **drop only Amount**. For invoicing, Item matters more than Amount, because it shows how much of an accepted order is still un-invoiced.
- **Clicking a row opens a separate invoicing detail page**, laid out like the order detail. Today it opens a pop-up, and it must not open the order detail ("view won't take you to order details; it's a separate view, a detail page").

### Invoicing detail (new page)
- Header fields read out in the meeting: **ID (order), Customer, Mobile, Invoice Date, Source, Reference (estimate)**.
- Keep the order details section ("Order Details, keep it") and an invoice summary.
- **The item table is the part to change:**
  - **Accepted**: the quantity accepted on the Orders page. Today it's labelled "Ordered", which he said doesn't say what it is.
  - **Invoice**: the input. It shows the **current stock as faded text** until you type the quantity to invoice now.
  - **Remaining**: starts at Accepted minus everything already invoiced, and drops as you type.
- Delivery mode (Delivery / Self Pickup) and the pickup code step stay as they work today ("everything above is fine").

### Partial status
- After a partial invoice, **"Invoiced" reads "Invoiced (Partial)"** in the order's progress steps and its status badge, wherever that order's detail appears: retailer Purchase Order detail and list, wholesaler Purchase Order detail and list, and the wholesaler Orders detail and list.
- **Remove "Delivered (Partial)"**. It exists today, but Rony said Delivered has no partial state.

## What exists today (checked 2026-12-15)

- **Sidebar:** Supply Management → Order Management, **Dispatch Orders** (`/warehouse/dashboard/dispatch-orders`), Delivery Management. The Orders page header has a "Dispatch Board" button. The order detail has "Prepare Dispatch" and "Dispatch" buttons.
- **Dispatch page** (`dispatch-orders/page.tsx`, 688 lines):
  - Four KPI cards (All / Ready / Partially Invoiced / Invoiced).
  - Search, Invoice filter, Date filter, and tabs.
  - Columns: Order ID, Customer, Area, Items, Invoice, Delivery, Action.
  - The Dispatch action opens `DispatchOrderModal`: Full/Partial strategy cards, an item table (Product, Ordered, Dispatched, Dispatch Now, Remaining), Delivery mode, and the pickup code step.
- **Backend already supports partial invoices:**
  - `warehouse.getDispatchDashboard` returns per-line approved / invoiced / remaining from `buildInvoiceProgress`.
  - `warehouse.confirmDispatch` creates a full or partial invoice with typed quantities plus the fulfillment mode.
  - The queue status (ready / partially_invoiced / invoiced) comes from the invoiced quantities.
  - The dispatch data has **no stock per line**. `warehouse.getOrderDetail` does (`item.stock.availableQty`).
- **Order statuses:** `helpers/purchase-order-stage.ts` maps orders onto Submitted → Accepted → Invoiced → Delivering → Delivered.
  - `partially_invoiced` and `invoiced` are both "Invoiced", with no Partial label.
  - "Delivered (Partial)" is shown when some invoices are delivered.
  - `PurchaseOrderStatusBadge` only knows the "(Edited)" suffix.

## Phases

Rony and the meeting agreed that orders come before invoices, so Order Management goes first. Each phase gets a type-check, Biome, a browser check, then a commit and push.

### Phase 1: Order detail cleanup (wholesaler `order-management/[id]`)
- Remove the Invoice Progress panel and the Order Tracking panel. The two-column row becomes the Payment Summary alone.
- Item table: rename "Subtotal" to **Value**, and "Price" to **Rate**, matching the PO detail's Qty · Rate · Value. Mobile keeps its four columns.
- `OrderChargesEditor`: put label, %/৳ switch, input and amount on **one row**, so the four charge lines line up with Subtotal and Grand Total. On a phone, the amount wraps under the input only if it doesn't fit.
- Rename "Prepare Dispatch" to **Prepare Invoice**, and "Dispatch" to **Invoicing**, which links to this order's invoicing page once Phase 3 lands. The no-invoices hint text changes to match.

**Done (2026-12-15)**:
- Invoice Progress and Order Tracking panels removed. The Payment Summary sits under the totals column.
- Item table columns are Rate and Value.
- Each charge (Discount, VAT, Delivery, Other) is one line: label, %/৳, input, amount. The totals column widens to 26rem while the order is pending. On phones the labels shorten to "Delivery" and "Other" so the line fits, and the % hint is a tooltip.
- Buttons read Prepare Invoice and Invoicing (still linking to the dispatch page until Phase 2), and the server message says "ready for invoicing".
- Checked in Edge as Algoverse, on a pending order (typing 10% showed −৳1,300 live, not saved), an accepted order, and a 390px-wide frame.

### Phase 2: Invoicing list
- Move the page to **`/warehouse/dashboard/invoicing`**. The old `/dispatch-orders` redirects there, so bookmarks keep working.
- Sidebar item and page title become **"Invoicing"**. The Orders page's "Dispatch Board" button becomes **"Invoicing"**.
- Remove the KPI grid and its chart/trend helpers.
- Keep the search, Invoice and Date filters, and the Ready / Partial / Invoiced tabs.
- **Columns:**
  - ID No: order number.
  - Customer: name and phone.
  - Location: area, then city.
  - Item: see Open questions.
  - Amount: order value.
  - Status: Ready / Partial / Invoiced. This replaces the separate Invoice and Delivery columns.
  - The row's action icons stay on desktop.
- **Mobile:** ID No, Customer, Location, Item, Status (no Amount).
- **Row click** opens the invoicing detail page (done in Phase 3).

**Done (2026-12-15)**:
- The page lives at `/warehouse/dashboard/invoicing`, and `/dispatch-orders` redirects there. The files were moved file by file, because Windows wouldn't rename the folder while the dev server watched it.
- Sidebar (Supply Management → **Invoicing**), the Orders page button, the order detail's Invoicing button and the wholesaler fulfillment stages all point there. The retailer's own Dispatch Orders is unchanged.
- Title "Invoicing" with no subtitle. The KPI cards and their chart/trend code are gone. Search, Invoice and Date filters and the All/Ready/Partial/Invoiced tabs stay; the tabs scroll sideways on phones.
- Columns (Phase 2): ID No · Customer (name, phone) · Location (area, city) · Item ("remaining / accepted") · Amount · Status · Action. Replaced on 2026-12-15 by the client's table, see Phase 4.
- Clicking a row opens the invoicing pop-up when there's something to do; otherwise it opens the order detail. Phase 3 replaces the pop-up with the detail page.
- Checked in Edge as Algoverse: the old link redirects, the Ready and Invoiced tabs, a row click (pop-up closed without invoicing), a 390px-wide frame, and the Orders page button.

### Phase 3: Invoicing detail page `/warehouse/dashboard/invoicing/[orderId]`
- **Backend:** add `warehouse.getInvoicingDetail({ orderId })`. It returns the same card as `getDispatchDashboard` for one order, plus:
  - each line's current **stock** (available qty for the variant);
  - Product ID and size;
  - the estimate number when the order came from one;
  - the customer's phone;
  - the order's invoices.

  Invoicing itself keeps using `confirmDispatch`, with no change to how invoices are created.
- **Page, laid out like the order detail:**
  - Back to Invoicing.
  - **Header**: Order ID, Customer, Mobile, Invoice Date (latest invoice, "—" before the first), Source (Direct / Salesman / Estimate), Reference (the estimate number, linked).
  - **Order Details**: the accepted lines with Value, read-only.
  - **Invoice Summary**: totals invoiced so far and the order's invoices, each opening the invoice viewer.
  - **Invoicing table**: Product ID · Product Name · Variant · **Accepted** · **Invoice** (input: faded stock until typed, max = remaining) · **Remaining** (live).
  - **Delivery Mode**: Delivery / Self Pickup, as today.
  - The **invoice total** for the typed quantities, and **Create Invoice**.
  - After submitting: the delivery handoff or the pickup code step, as the pop-up does today.
- Retire `DispatchOrderModal` and the Full/Partial strategy cards, since typing the quantities replaces them. An **"Invoice all remaining"** shortcut fills every box with its remaining quantity.
- Mobile: each line becomes a card (name, variant, Accepted / Remaining, and the input).

**Done (2026-12-15)**:
- **Backend:** instead of a new endpoint, `warehouse.getOrderDetail` gained an `invoicing` block, because it already returns stock, Product ID, size, customer phone, source and estimate. The block holds:
  - `eligible`: the order is accepted, and any change the seller made has been accepted by the buyer;
  - the queue `status`;
  - per line, `approvedQty` / `invoicedQty` / `remainingQty`, using `buildInvoiceProgress`, the same rules as the list;
  - the invoices, oldest first, with delivery mode, `needsFulfillmentConfig` and `awaitingPickup`.
- **Page:** `invoicing/[orderId]` (`_components/invoicing-detail.tsx`), as planned.
  - The Invoice box shows the stock as faded text, which turns red when stock is below what's left to invoice. You can still invoice above stock.
  - Remaining drops as you type. "Invoice all remaining" fills every box.
  - Create Invoice calls `confirmDispatch` (create, partial with the typed lines).
  - A delivery invoice shows a note linking to Delivery Management.
  - An invoice waiting for its pickup code shows **Complete Self Pickup**, and new invoicing waits until the pickup is completed. An invoice with no delivery mode shows **Delivery Mode** (`confirmDispatch` configure).
  - On phones, each Invoicing line is a card.
- The list row and its action button open this page. The order detail's Invoicing button opens this order's page.
- `DispatchOrderModal`, `DispatchItemTable` and the Full/Partial cards are removed.

**Matched to the client's mockup (2026-12-15)**, which the user shared after Phase 3. The page now runs top to bottom:
- **Header:** `[← Back] ORDER #<order> [X]`.
- **Info:** ID (the order number, which is the PO number in this app), Invoice Date ("11:30 PM, 25-Jul-2026", now while invoicing), Source / Ref (estimate number with the source in brackets), Status (the PO stage badge) on the left. Customer with User ID (application number), Mobile, Area, Payment / Ref (method / Paid, Partial or Unpaid) on the right.
- **Delivery mode bar:** Self Pickup (the mockup's default) · Internal Delivery · 3rd Party Delivery.
  - Internal Delivery saves the invoice straight into the internal delivery queue (`fulfillmentMode` `internal_delivery`), skipping Delivery Management's type choice.
  - 3rd Party is shown disabled ("coming soon"), the same as in Delivery Management.
- **Item Dispatch Control:** Product ID · Product (with size) · Ordered (with unit) · Invoice (faded stock) · Remaining.
  - Below it are this invoice's Subtotal, Discount (x%), VAT, Delivery Charge, Other Charge and Grand Total, worked out the same way as the server's `calculateDispatchInvoiceSnapshot`.
  - `getOrderDetail.invoicing.charges` returns the order totals and what earlier invoices already took.
  - We use Product ID instead of the mockup's SKU, per the earlier review.
- **Note + Upload Proof** beside the **Payment Summary** (Grand Total, Paid Amount, Balance Amount for this invoice).
  - The note is saved as the invoice's `admin_notes`.
  - Files are saved in the new `invoice.proofs` column (migration 0111, applied) and uploaded to the `invoice-proofs` folder.
- **Order Flow Tracker:** the PO tracking steps.
- **Actions:**
  - Cancel goes back to the list.
  - Save Draft keeps the quantities, mode, note and files in this browser (localStorage) until Generate.
  - Generate creates the invoice and shows a View Invoice link.
- The Order Details and Invoice Summary panels were dropped because the mockup doesn't have them. The invoices stay on the order detail page.

### Phase 4: Partial status
- `purchaseOrderTracking`:
  - the Invoiced step reads **"Invoiced (Partial)"** while the order has invoices but un-invoiced accepted quantity left (status `partially_invoiced`);
  - drop "Delivered (Partial)".
- Return a `partial` flag next to `stage` / `edited` wherever the stage is computed (`purchase-order-board.ts` and the order-detail endpoints). `PurchaseOrderStatusBadge` shows "Invoiced (Partial)".
- Check every place these are used:
  - retailer Purchase Orders list and detail;
  - wholesaler Purchase Orders list and detail;
  - wholesaler Orders list and detail;
  - the Invoicing list's Status.
- Update `purchase-order-stage.test.ts` for the new labels.

**Done (2026-12-15)**:
- **Stage helper:** `isPurchaseOrderPartiallyInvoiced(status)` (status `partially_invoiced`).
  - `purchaseOrderTracking`'s Invoiced step reads "Invoiced (Partial)", in the warning tone, while the order is partly invoiced.
  - "Delivered (Partial)" is gone; Delivered is always "Delivered".
- **`partial` flag:** returned next to `stage` / `edited` on the PO list rows and on `purchaseOrderSummary`, which the retailer and wholesaler PO detail and the wholesaler order detail all use.
- **`PurchaseOrderStatusBadge`:** takes `partial` and shows "Invoiced (Partial)" at the Invoiced stage, in place of "(Edited)" (open question 4). It's passed on:
  - the PO list and PO detail;
  - the wholesaler order detail;
  - the Invoicing page.
- **Wholesaler Orders list:** its own badge and its Status filter read "Invoiced (Partial)" instead of "Partially Invoiced".
- **Supplier pages:** the Purchase History status reads "Invoiced (Partial)".
- **Tests:** `purchase-order-stage.test.ts` was updated and gained a partial test (6 pass).

**Invoicing list per the client's table (2026-12-15, sent during Phase 4):**
- **Columns:** Order ID · Customer · Location · Items · Amount · Invoice, one value per cell. Gone: the phone under the customer, the city under the area, the Status badge and the Action buttons.
- **Items** is the number of accepted products, as on the Orders list. **Invoice** reads Full, Partial, or nothing before the first invoice.
- **Phones** leave out Location so the order number fits.
- The search, filters and Ready / Partial / Invoiced tabs stay. The row opens the order's invoicing page.

## Open questions for Rony (defaults used if he doesn't answer)

1. **Item column on the Invoicing list:** item count, or quantities? He said Item matters because it shows what's still un-invoiced. Default: **remaining quantity out of accepted**, e.g. "20 / 40".
2. **Order Tracking on the order detail:** removed entirely, or moved somewhere else? Default: removed. Progress is still visible on the retailer's PO detail.
3. **Invoicing above stock:** today invoicing doesn't check stock. Should a quantity above the current stock be blocked, or only shown in red? Default: shown in red, not blocked, the same as the Approved Qty box.
4. **"Invoiced (Partial)" and "(Edited)" together:** once an order is partly invoiced, the badge shows only "Invoiced (Partial)". "Accepted (Edited)" stays on the Accepted step of the progress line.
5. **Orders list columns:** the meeting read out "Order ID, Customer Type, Quantity, Amount, Status — the columns will be updated". Today's list has Order ID, Customer, Type, Items, Amount, Status, Action. Default: no change until he confirms. If "Quantity" means total units, Items changes to show units.
6. **The retailer's own Dispatch Orders page** (its sales to consumers): rename it to Invoicing too? Default: no, wholesaler only, as discussed.
