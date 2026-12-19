# Client review 2026-12-20 (Rony, 2-day meeting)

Every request in the transcript, checked against the code as it stands now. Ordered small to large.
"W" = wholesaler, "R" = retailer.

## A. Small updates to existing pages (can start now)

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 1 | W Invoicing list | Remove the **Invoice** column. Keep Items + Amount (Items already shows status; column costs space on phone) | Columns: Order ID · Customer · Items · Amount · Invoice (`invoicing/_components/dispatch-columns.tsx:170-181`) | XS |
| 2 | W Invoicing detail | If a box is left **blank**, the ordered (remaining) qty is invoiced. "It worked like that yesterday, now it doesn't" | Box starts empty with **stock** as the faded placeholder (`invoicing-detail.tsx:529-537`); submit sends only typed values and blank = error "Type how many…" (`:367-369`, `:473-477`). Only "Invoice all remaining" fills them (`:456-463`) | S |
| 3 | Promotions (W + R) | Remove the **KPI cards** at the top | Total / Active / Scheduled / Expired metrics (`features/offers/offers-dashboard.tsx:139-142`) | XS |
| 4 | Promotions (W + R) | Remove the **"Show all offers"** extra text at the very top | Subtitle "Showing All Offers", hard-coded on the server (`offers-dashboard.tsx:128`, `services/owner-offers.ts:691`) | XS |
| 5 | Promotions (W + R) | Search + filters **like Purchase Order list** (3 filters) | Pill groups Status / Type / Date (`offers-dashboard.tsx:146-186`). PO list uses `CatalogFilterPanel` + 3 `FilterSelect` (`purchases/purchase-order-list-view.tsx:120-161`) → reuse with Date Range, Status, Type | S |
| 6 | R POS | Payment methods = **Cash, Bank, Online Payment** only. Remove bKash and Nagad. Cash selected by default | 4 buttons cash / bkash / nagad / bank (`shop/.../pos/page.tsx:838-854`, server enum `retailer-pos.ts:70`) | S |
| 7 | R POS | **No due in POS** | Due allowed with a named customer (`retailer-pos.ts:794`, saved as "due" when paid = 0 `:870`) | S |
| 8 | R POS | **No manual Discount and no manual VAT.** Discount comes automatically from offers; VAT automatic | Manual Discount + VAT inputs with BDT/% (`pos/page.tsx:817-824`). Offer applied on the server only, never previewed in the cart (`retailer-pos.ts:766-792`) | S–M (needs an offer preview call) |
| 9 | R POS | Selected customer shows **only the due amount** beside it | R shows name · phone, no due (`pos/page.tsx:777-808`). W already shows "Customer due" (`pos-customer-entry.tsx:207-229`) → reuse | S |
| 10 | R POS | Cart side panel must **not scroll on its own**; the whole page scrolls down | Cart list `max-h-80 overflow-y-auto` (`pos/page.tsx:685`) inside a sticky `overflow-y-auto` aside (`:659`) | XS |
| 11 | POS filters (R, then W) | Filters = **Type, Category, Sub category** only (no Brand, no Variant) | R: Type, Category, Subcategory, Identity, Brand, Pack (`pos/page.tsx:483-537`). W: Type → Pack tree only, no Category/Subcategory (`warehouse/.../pos/page.tsx:473-570`) | S |
| 12 | Offer create/edit | Offer is on a **product, applies to all its variants**. No variant picker | "Variant" select (`features/offers/offer-shared.tsx:525-546`); engine matches variantId when set (`services/retailer-offer-engine.ts:185-193`) | S |
| 13 | Return list (W + R) | Match the client doc: a **column is missing**; Status and View side by side; **same as the Purchase Order list** | Desktop: Invoice · Party · Amount · Status · View. Phone drops Status (`features/returns/owner-returns-page.tsx:100-108`). No Item column, no filters (PO list has Item + Date/Status/Name) | S (needs client doc) |
| 14 | Return View modal | Same elements as PO detail; **ID number missing**; top content too much | Return Information panel has 10 rows (`owner-returns-page.tsx:259-311`); product table has no Product ID on desktop (PO detail has) | S (needs client doc) |
| 15 | Promotions list columns | 4 columns per client doc (Template name = offer name, Product name, Offer details, Validity…); remove extra columns | 8 columns: Offer ID, Name, Product, Type, Discount, Validity, Status, Action; no phone layout, scrolls sideways (`offers-dashboard.tsx:188-274`) | S (needs client doc) |

## B. Bigger work (new features)

| # | What | Notes |
|---|------|-------|
| 16 | Storefront: offer badge **"14% save"** + **strikethrough** old price on product card and product detail | Nothing like it today (`storefront/storefront-product-card.tsx:299`, `trade-product-detail-client.tsx:171,227`). Server must send the offer price per product. Unused precedent: `components/shared/product-card.tsx:67-94` |
| 17 | New offer template: **order total ≥ X ৳ → flat Y ৳ off** (e.g. buy 10,000 → 100 off) | Admin template has `minimumOrderAmount` but it is not copied to `retailer_offer` or checked by the engine. Needs column + form field + engine check on basket subtotal |
| 18 | POS **New / Exchange** per cart line; product cards one per size; selected-item card per client screenshot | Neither POS has New/Exchange. Cards are one per variant (pack = size), which may already match "one card per size" |
| 19 | R POS payment **connected to Finance** | R only writes `posPayment` (`retailer-pos.ts:905-916`). W already posts journals (`warehouse-pos-accounting.ts`) |
| 20 | Same POS rules on **W POS** | W has no offer engine, no VAT, discount via dialog, payment via finance accounts. Client: "apply the same to wholesaler" once the POS doc comes |
| 21 | **Offer Performance** page (new) per client doc: performance summary, orders, offer sales, eligible orders, successful usages | Today only a 3-number snapshot in the View modal |
| 22 | **Create Return** flow per client doc: customer applies from Returns page (link) or from order page (prefilled); enter order/invoice no → items list → return qty per item (blank allowed) → Confirm; seller approves, receives, stock back | No owner Create Return UI. Only invoice cancel writes a return. `returns.submit` takes per-item qty but is admin/rider/salesman only; approve + restock is admin only |

## Not changing
- Invoicing Amount order swap: client said "no need".
- Estimate mobile view: client said fine.

## Waiting on the client
- POS document (mobile + web view, product card, payment block): client will send. Items 18 and 20 depend on it.
- Return doc and offer doc (items 13–15, 21, 22) are the ones the client already gave; they are not in the repo.

## Open questions
- Item 2: if the seller types qty for some items and leaves others blank, do the blank ones invoice their full remaining qty (and 0 skips one)? And if stock is below remaining, what happens?
- Item 6: client said Cash can be unselected, but also "no due in POS". What does a sale with no method mean?
- Item 8: where does the automatic VAT rate come from? (no VAT setting exists for R POS today)
