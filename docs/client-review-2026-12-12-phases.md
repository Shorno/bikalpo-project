# Client review 2026-12-12: retailer and wholesaler pages

Source: the meeting transcript the user pasted on 2026-12-12 (Rony bhai is Speaker 1). Topics, in the order they came up: admin rules font, invoice preview, returns filter, supplier list and detail, supplier payment, customer list and detail, wholesaler ↔ retailer link, Follow page, estimates outside the salesman panel, wholesaler Orders list, wholesaler order detail. The phone call in the middle (results polling, Cloudflare proxy, CPU) belongs to another project, so it's left out.

"The purchase filter" below means the retailer Purchase Orders filter: **Date range, Status, Name**, with 30 rows per page by default. Rony used it as the reference for every list in this meeting.

We do one phase at a time, check it in the browser, then move on. Phase order follows dependencies: Feature 6 (the link) comes before the Customer pages, and Feature 5 (payments) before Payment History. Feature numbers below are topics, not phase numbers. The table maps phases to features.

## Status

| Phase | What | Size | Status |
|---|---|---|---|
| 1 | Quick fixes: admin Inventory Rules font (F1); wholesaler Orders header, KPIs, text (part of F11) | S | Built and checked in the browser (admin, wholesaler) 2026-12-12. Committed 5e04f47b |
| 2 | Supplier list and detail, retailer and wholesaler (F3, F4) | M | Built and checked in the browser (desktop and phone) 2026-12-12. Committed: retailer 69946bfe, wholesaler in the commit after it |
| 3 | Supplier payment works, and Payment History fills (F5) | M | Manual suppliers done, pushed 0f5c9d41 (form fa96b030); connected suppliers and Finance left as they are |
| 4 | Customer list and detail (retailer = consumers, wholesaler = retailers + wholesalers; wholesaler page is "Coming Soon" today) (F6, F7, F8) | L | Done, pushed 23f9e73b |
| 5 | Wholesaler Orders list: filter, columns, alignment, mobile (F11) | M | Done, pushed 41419a14 |
| 6 | Wholesaler order detail: PO detail layout, New/Exchange, Variant, Requested/Approved Qty with muted stock hint (F12) | M–L | Done, pushed 0741bdea |
| 7 | Invoice preview as a picture/PDF, retailer and wholesaler (F2) | M | Done, committed a0bb8257 (pulled ahead of Phase 3) |
| 8 | Follow page (cards, follower count, who may follow whom): new follow table, migration (F9) | M–L | Done, pushed 4e41006e (migration 0108); wholesaler Connected Suppliers + My Warehouses pushed 995f6fce; admin banner slider left for later |
| 9 | Estimates usable with no salesman (F10) | M–L | Wholesaler built and checked in the browser 2026-12-12, uncommitted; migration 0109 applied. Retailer → consumer estimates left for a later phase (user's choice) |
| 10 | Returns list filter, with the returns work (F13) | S | Waits on the returns feature |
| — | Salesman panel data fix; send Rony the salesman login | S | Not started |

---

## Feature 1: Admin Inventory Rules font

What Rony said: the font on admin **Advanced/Inventory Rules** doesn't match. "The same font everywhere."

- Use the admin panel's normal font family, sizes and weights on the Inventory Rules page (and the Variant Attributes page built with it).
- Shorno said the rules page needs more testing as well. Run through each type column and rule row once after the font fix.

Done when the page reads in the same type as the rest of admin.

**Built 2026-12-12:**
- Every element on the page was already Poppins. The mismatch was size: a 24px page title where the catalog pages use the 18px `CatalogPageHeader` card, and 12px cell text where the catalog table uses 14px.
- Inventory Rules and Variant Attributes now use `CatalogPageHeader`. The extra `p-4 sm:p-6` padding is gone (the admin layout already pads).
- Chips, + Add, ON/OFF, Any/Off and the Delivery Charge buttons are 14px. Row help notes stay 12px and muted.

**Now:** `app/(dashboard)/dashboard/admin/product-rule-settings/page.tsx`. It sets no font family of its own, but it uses a raw `<table className="text-sm">` instead of the shadcn `Table` and has its own `p-4 sm:p-6` padding. Check it in the browser next to another admin page to find which text differs (headers, cell size, weight).

## Feature 2: Invoice preview (retailer and wholesaler)

What Rony said: the client doc shows an invoice preview in the admin panel. Do it the same way: clicking an invoice opens it **as a picture or PDF**, and "it looks good". The invoice list itself doesn't change.

Invoice content, top to bottom:
- **Seller**: the retailer's or wholesaler's name (the business issuing the invoice).
- **Invoice code**.
- **Customer block**: name, location, mobile number, due. The same layout whether the customer is a retailer, a wholesaler or a consumer.
- **Remove the customer ID** from the invoice. Rony struck it out during the meeting.
- **Item rows**: Product ID, Product Name followed by **New** or **Exchange** (not the brand), Variant, Quantity, Price, the same as the purchase order table.
- Totals and the rest as on the current invoice.

Open: the clicked invoice shows a rendered picture/PDF in a viewer. Decide image vs PDF (a PDF also covers download/print).

**Now:**
- Neither seller panel has an invoices list page. The retailer sees an "Order Invoice List" inside the PO detail (`components/features/purchases/purchase-order-detail-view.tsx` ~l.513). Clicking one opens `InvoiceDialog` (~l.631), which shows only product, qty, rate and total lines.
- Rony's "the list stays the same" refers to that invoice list (Shorno: "the invoice gets added for the retailer's warehouse").
- Admin invoice detail (`app/(dashboard)/dashboard/admin/invoices/[id]/page.tsx`) has a Download PDF button. It calls `adminInvoice.getPdfUrl` → `/api/invoices/{id}/pdf`, but there's no source for that route (only built files in `apps/server/dist`). Treat the PDF as not working.
- Reusable pieces: `lib/warehouse-pos-invoice.ts` (pdf-lib, `printWarehousePosInvoice`), `lib/retailer-pos-receipt.ts`.

Plan: one shared invoice layout component (HTML, A4-proportioned) rendered inside a dialog as a "picture". Add print/download through the existing pdf-lib helper or `window.print`. Use it from the PO invoice list (retailer), the wholesaler order invoices, and admin.

Built (2026-12-12), from the layout Rony's team sent after the meeting:
- Order on the page: BIKALPO INVOICE; seller name (seller code); invoice number with a QR code on the right; customer block centred (name, location, phone, "Due ৳… (COD)", no customer ID); PRODUCT DETAILS (SKU | Product Name Variant | Qty | Price, where Price is the line total); Subtotal, Product Discount, VAT / Tax, Delivery Charge, Shipping Charge, GRAND TOTAL (Other Discount / Other Charge rows only when above 0); "→ note / delivery date" (note cut to 50 characters); footer "Powered by Bikalpo.com" + invoice date-time, "Thank you for shopping with Bikalpo."
- Product name rule: name + New/Exchange when the product has a Type, else the brand (skipped if the name already has it) + size, e.g. "Petromax LPG New 12KG".
- API: `invoiceDocument.get` (`packages/api/src/routers/invoice-document.ts`). Admin, or the buyer, or the selling shop/warehouse of that invoice; anyone else gets Not found. Seller code = warehouse/seller application number.
- Web: `components/features/invoices/invoice-document.tsx` (A4-width page) and `invoice-preview-dialog.tsx` (page scaled to fit like a picture, with Image (PNG), Print and PDF; the PDF reuses the warehouse POS pdf-lib helper, which keeps rows from splitting across pages).
- Opens from: retailer PO detail → Order Invoice List view icon; wholesaler Sales → an order invoice → Print Invoice (POS sales keep their own receipt); admin invoice detail → View / Download (replaces the broken Download PDF).
- Not covered: the wholesaler order detail has no invoice list yet (Phase 6), and the retailer's own consumer sales have no invoice screen to hang it on.

## Feature 3: Supplier list (retailer)

Retailer panel → Suppliers.

- **Filter**: the purchase filter (Date range, Status, Name), in place of the current one.
- **Remove the KPI cards.** Rony: "No, KPI won't be there."
- **Columns**: Supplier ID, Supplier Name, Category, Location, Purchase, Action (view).
  - **Category** currently shows the location. Show the real category, and keep Location in its own column.
  - The category field can't be selected (in the add/edit supplier form). Fix it.
  - **Purchase** = total purchased from that supplier over the **last 12 months** (a business may have run for years). Rony asked for this to be noted.
- **Rows**: 30 per page by default, as before.

**Now** (`app/shop/(management)/dashboard/suppliers/page.tsx`):
- Search, All/Active/Suspended tabs (l.256) and a Category select (l.264).
- 3 KPI cards: Total Purchase, Total Paid, Payable (l.283–343). Remove them.
- Columns: Supplier Name, Category, Contact, Total Purchase (all time), Status ("Top Supplier" badge), Actions (view/edit/delete) (l.382).
- No pagination: `shopOwner.getSuppliers` (`packages/api/src/routers/shop-owner.ts:6506`) returns every row. Add paging (30) and a `last12Months` purchase total on the API.
- "Category" is one hand-picked product category on the supplier form, shown as "None" when blank (l.423). The location showing in its place is what Rony saw. Check the form's category select.
- Reuse the purchase filter parts: `CatalogFilterPanel` + `FilterSelect`, as in `purchase-order-list-view.tsx` l.120–161.
- In the meeting the retailer's list had both platform **warehouses** (`connected-suppliers`) and manual **suppliers** (`suppliers`). Confirm Rony means both get this layout. Feature 6 suggests one Suppliers list holding both kinds.

**Decisions (user, 2026-12-12):**
- **Category** = the product category the supplier supplies, picked from the existing categories on the supplier form. Fix the select so it can be picked, and show it in the Category column (Location gets its own column).
- **Two pages, same layout**: manual `suppliers` and platform `connected-suppliers` both get the new filter, columns, 30 rows and the trimmed detail page.
- **One list since 2026-12-15** (12-14 meeting, transcript lines 39–55 and 101, missed at first): Suppliers holds manual suppliers and platform wholesalers together, on both panels. A wholesaler is a supplier once the buyer has ordered from it (any order not cancelled), or through an active connection from the old connect flow; Joined = connection date, else first order. `suppliers/[id]` opens either kind (a number = manual, else the wholesaler's user id, `SupplierDetailRoute`). The `connected-suppliers` pages redirect there and their sidebar links are gone. Still open: the Follow page's Connect button to search for unknown wholesalers.
- **Detail keeps only** header, Basic Information, Purchase History and Payment History. Everything else goes: summary cards, Due Alert, Bill, Expense, Advance, Product Supply Breakdown and reminders.

**Built 2026-12-12 (Phase 2, F3 + F4):**
- API: `packages/api/src/routers/helpers/supplier-pages.ts` serves both portals. Retailer: `shopOwner.getSupplierPageList` / `getSupplierPageDetail` (manual + connected). Wholesaler: `warehouse.getSupplierPageList` / `getSupplierPageDetail` (manual only). The old supplier procedures are untouched.
- **Wholesaler too** (user, 2026-12-12): `warehouse/.../suppliers` list and detail use the same components with `portal="warehouse"` (`supplier-portal.ts` holds each portal's API calls and links). Wholesaler Purchase opens Quick Purchase with the supplier picked (`?supplier=<id>`); Payment opens its Finance → Payable; purchase rows open the new `warehouse/.../purchases/manual/[id]`, which reuses the retailer's manual purchase page (the purchase API is scoped to the signed-in owner).
- Shared UI in `apps/web/components/features/suppliers/`: `supplier-list-view.tsx`, `supplier-detail-view.tsx`, `supplier-form-dialog.tsx`. The four pages (`suppliers`, `suppliers/[id]`, `connected-suppliers`, `connected-suppliers/[id]`) are thin wrappers now.
- List: Date Range / Status / Name filter plus search, 30 rows a page. Columns exactly per the client's table (user, 2026-12-12): ID, Supplier Name, Location, Purchase (last 12M, or the picked range), Action (View). Category is not a list column; it shows on the detail page. Phone: ID, Name (location under it), Purchase, Action.
- Supplier ID: manual = `SUP-` + id padded to 4 (no supplier code field yet); connected = the warehouse application number.
- Category: manual = the category picked on the supplier form (select fixed: it now opens as a popper inside the dialog); connected = the warehouse's top stocked category, else top ordered.
- Detail, in the client's order (user's layout, 2026-12-12):
  1. Header: Back, avatar, name, Supplier ID; Edit and Activate/Deactivate (manual only; Delete sits in the "⋯" menu). Under it: "● {Category} Supplier" and Balance (what the shop still owes).
  2. Basic Information (Supplier Name, Supplier ID, Phone, Email) beside Business Information (Category, Status, Joined Date, Address).
  3. Purchase History: Order No, Items, Amount, Due, Action (View opens the PO detail).
  4. Payment History: Invoice No, Order No, Method, Amount, Reference. Rows come from the real `payment` table (by purchase/order) plus ledger `supplier_payment` rows. Invoice No = the supplier's bill number (manual) or the allocated invoice (connected); Reference = the payment's reference or transaction ID.
  5. Location: address with Open In Map (Google Maps, by the wholesaler's map pin when saved, else by the address).
  6. Call, WhatsApp, Website, Facebook. Website = the wholesaler's store. Facebook has no field anywhere, so it stays disabled until one is added (needs a migration).
  7. Action Panel: Payment (manual: Finance → Payable, until Phase 3 adds per-invoice pay; connected: disabled), Purchase (manual: Add Stock with this supplier picked; connected: the wholesaler's store), Reminder (disabled; reminders were set aside in the meeting).

**Add/Edit supplier form (follow-up 2026-12-12, from the client's mock):** "Add New" with Name *, Category | Phone, Email | Address, then Cancel / Save. Company, Contact Person, Credit Limit, Notes and Return Pack Agreement are gone from the form. Saving sends only the five fields, so values already stored stay as they are. Shared by retailer and wholesaler (`supplier-form-dialog.tsx`).

## Feature 4: Supplier detail (retailer)

- **Sections**: only **Basic Information** (basic info + business information), **Purchase History**, **Payment History**. Drop billing, expense and the other tabs.
- **Basic Information**: supplier name, supplier ID, phone, email, business information. **Location moves up** into this block. The **call / WhatsApp / website / Facebook** buttons move **down** below it.
- **Purchase History**: what was bought from this supplier (order number, items, amount, due, status). Clicking view opens the existing purchase order detail page.
- **Payment History**: invoice, order number, method, amount. Today the table has headers but no rows (see Feature 5).
- **Payment / purchase reminders and everything below them: skip for now.**

**Now** (`suppliers/[id]/page.tsx`):
- No tabs. One long stack: header (l.326), 5 summary cards (l.452), Due Alert, Bill History (l.515), Expense History (l.587), Supplier Advance (l.636), Purchase History (l.704), Product Supply Breakdown (l.916), Payment History (l.963).
- Contact is plain text in the header grid (l.401–447). There are no call/WhatsApp/website/Facebook buttons yet, so add them below the info block. Website and Facebook may need new supplier fields.
- Remove: summary cards, Due Alert, Bill, Expense, Advance, Product Supply Breakdown. Keep: header, Basic + Business info, Purchase History, Payment History.
- `connected-suppliers/[id]` (the platform warehouse detail, 15 cards) needs the same trim if it's part of this.

## Feature 5: Supplier payment works and shows up

What Rony said: "I tried to pay, but I can't pay from anywhere." The old invoice menu (Pay, Download…) is gone since the design change. Shorno paid 17,400 in full from the supplier-specific Pay on the supplier detail page during the meeting, and it showed.

- Make paying a supplier easy to find. The supplier detail Pay works. Bring back a Pay action from the purchase order / invoice as well.
- Every payment, from either place, appears in that supplier's **Payment History**, invoice-wise: Invoice, Order number, Method, Amount, date.
- Payments are made **per invoice/order**, not as a lump sum against the supplier.

Done when a payment made from the PO and one made from the supplier page both show in Payment History with the right invoice.

**Built (2026-12-12): manual suppliers only, nothing in Finance changed (user's call).**
- Supplier detail → Action Panel → Payment opens a Pay dialog on the oldest purchase with a due. Each Purchase History row with a due has its own Pay button.
- The dialog shows: the purchase (switchable), the amount (defaults to the full due, can't exceed it), Cash or Bank, the paid-from account and an optional reference. It calls the existing `purchase.addManualPayment` used by the manual purchase page. That one call lowers the purchase due and the supplier balance, posts the journal and appears in Payment History with Invoice No (supplier bill) and Order No.
- Connected suppliers: Payment stays disabled ("Pay this supplier from its purchase orders").
- The Action Panel's link to Finance → Payable is gone (`payHref` removed).
- Purchase History and Payment History show the purchases' own dues and payments, as before. Nothing on the supplier detail is linked to a Finance page.
- The Pay dialog keeps its "Paid from" Cash/Bank account, so a payment lowers that account's balance (user decision 2026-12-12).
- Known data gaps, not fixed:
  - A Finance → Payable payment isn't tied to a purchase, so it doesn't lower any purchase's due (e.g. Fresh LPG: Balance ৳0, purchases still due). Tried applying such payments to the oldest dues on this page; the user had it undone, since it hid dues and Pay.
  - A balance with no purchases behind it (an opening balance) can't be paid from here. Example: wholesaler supplier Akbar, ৳11,400.01.

**Now: why Payment History is empty.**
- It reads `financialLedger` rows with `referenceType='supplier_payment'` and `referenceId=supplierId` (`shop-owner.ts:6672`).
- Only `supplierPayment.paySupplier` (`packages/api/src/routers/supplier-payment.ts:71`, used from finance/payable) and the finance supplier-expense flow (`finance.ts` ~l.3930) write those rows.
- The Bill/Expense/Advance sections come from **localStorage** daybook hooks (`components/dashboard/daybook/use-daybook-*.ts`) matched by supplier *name*. Daybook payments never reach the server.
- The detail header has no Pay button.
- Fix: one server-side "pay supplier against PO/invoice" path that writes the ledger row with the invoice/order reference. Call it from the PO detail, the supplier detail and the PO list's quick "Pay". Payment History lists those rows with Invoice / Order / Method / Amount.

**Changed (2026-12-14 meeting), retailer and wholesaler suppliers:**
- Supplier list: the Purchase column header is just "Purchase". The period is said once, in the note under the table ("Purchase covers the last 12 months", or "Purchase in the chosen range").
- Supplier detail Purchase History: the order number is plain text; only View opens the order. On a phone Pay and View stack in the Action column.
- A manual purchase (View from a manual supplier) now opens in the Purchase Order Details layout (`components/features/purchases/manual-purchase-detail-view.tsx`): Purchase Information, Product Details with totals and the note, Proof beside the Payment Summary, actions (Invoice = the attached bill, Pay, Add Stock for a verified draft, Cancel, Call), then Payment History with the refund steps once cancelled. Back goes to that supplier. The old page's Purchase / Inventory / Accounting history lists were dropped (the Purchase Order page has none).
- Pay (supplier detail and the purchase page) opens a form in the Day Book Bill layout: Supplier, Bill No (the purchase), Payment Date (today), Reference No, Payment Method, Payment Account, the Amount box, the bill row with its due and the amount to pay, then Bill Due / Paying Now / Due After. It still records a real payment against one purchase (`purchase.addManualPayment`). The Day Book Bill form itself records a new bill (a payable), so it is not reused. How payments split across orders is for a later review.
- Seen while checking: wholesaler purchase PO-20261213-001 (supplier Akbar, a quick purchase) has a due of ৳0 in its record although nothing is paid and its note says ৳81,700 is due, so it shows no Pay. A data/quick-purchase issue, not fixed here.

## Feature 6: Wholesaler ↔ retailer link (supplier = customer)

What Rony said: a retailer's supplier is a wholesaler, and that wholesaler's customer is the retailer. "These two are connected. Fix these two first, before fixing the pages."

- When a retailer buys from (or connects to) a wholesaler on the platform, the wholesaler appears in the retailer's **Suppliers**, and the retailer appears in the wholesaler's **Customers**, from the same data.
- A wholesaler's customers can be **retailers and other wholesalers**.
- Purchase totals on one side should match order totals on the other.

**Now:**
- Retailer `connected-suppliers` lists the platform warehouses the retailer is connected to.
- Wholesaler `connected-stores` lists approved retailer connections (`hooks/use-warehouse-connections`).
- The wholesaler **Customers** page (`app/warehouse/(management)/dashboard/customers/page.tsx`) is a "Coming Soon" placeholder.
- So the link mostly exists as "connections". Decision to make: is a customer anyone connected, or only those who have completed an order (Feature 7's rule)? Wholesaler-to-wholesaler buying (`warehouse-to-warehouse-storefront-order-flow.md`) must count too.

## Feature 7: Customer list (retailer and wholesaler)

Who counts as a customer:
- **Retailer** → consumers. **Wholesaler** → retailers and wholesalers.
- Someone becomes a customer when:
  - the seller adds them with **Add Customer** (name + phone number), or
  - an **online order** from them is **completed**.
- A **POS walk-in sale** does not create a customer (POS needs no customer info).

List page:
- **Filter**: the purchase filter (Date range, Status, Name).
- Columns as now: Customer ID, Name, Location, Orders, Action (view). Count/total like the purchase page.
- **Remove the "copy" block at the top**, since it isn't developed yet.
- **Remove "10 per page"**: 30 rows by default, like the purchase page.

**Now:**
- Retailer `app/shop/(management)/dashboard/customers/page.tsx` ("Customer book"):
  - 3 metrics, search only.
  - Columns: Customer, Contact, Relationship (pos/online/both), Address, History. No pagination. Detail opens as a side Sheet.
  - Customers today = POS customers added by hand (`retailerPos.createCustomer`) **plus every consumer with a b2c order** (`retailer-pos.ts searchCustomers`). Change: online customers count only once an order is **completed**. Hand-added customers stay. Walk-ins stay out.
- Wholesaler: "Coming Soon". Build from scratch, with the same list as the retailer.
- Rony's "copy" block and the "10 per page" are in his doc's design, not in our page. Build without them.
- Replace the side Sheet with a real detail route (`customers/[id]`) for both panels.

## Feature 8: Customer detail (retailer and wholesaler)

- **Header** (Back, Edit) stays as is. Rony checked and said it can't be shortened.
- Top row has two sides: **Customer Information** and **Assigned Salesman**.
  - If there are no employee accounts, or this customer has no salesman assigned, the **Business Summary** moves up into the Assigned Salesman slot.
  - In that slot, the Business Summary uses the same label: value layout as the salesman block ("Name: …", "Phone: …"). For example "Total Orders: 12" on one line, with the number beside the label, not below it.
- **Basic info** includes **Join date** = the date they became this seller's customer: when added with Add Customer, or when their first online order was completed. It isn't the date they signed up on Bikalpo.
- **Purchase History**: their orders (as on the supplier page).
- **Payment History**: invoice-wise payments (Invoice, Order number, Method, Amount).
- Remove the same extra block Rony struck out on the supplier detail page.

**Now:** none of these blocks exist on a customer page. "Customer Information" is on order detail (`order-management/[id]` l.422), "Assigned Salesman" on `connected-suppliers/[id]` (l.758), and "Business Summary" nowhere. Business Summary contents per the doc: Total orders, Pending, Phone, Area, Join date, totals/due. Join date needs a stored "became customer" date. Hand-added customers have `createdAt`; online ones need the first completed order date (compute it, or store it on a seller-customer link row).

**Built (2026-12-12), from the client's list and detail mocks:**
- Who is a customer: added by hand (name + phone), or an online buyer with at least one **delivered** order. POS walk-ins never count. A hand-added customer whose account or phone matches an online buyer is one customer, with both histories. No migration: hand-added customers are the existing POS customer rows (`warehouse_pos_customer`, shop or warehouse owner).
- API: `customerPage.list / detail / update` (`packages/api/src/routers/customer-pages.ts`), one router for both portals (owner from the session, "contacts" module).
- List: the Purchase Orders filter (Date Range, Status, Name) plus search, 30 rows. Columns ID | Name | Location | Orders | Action. IDs:
  - hand-added: `CUS-0013`
  - retailer/wholesaler buyers: their Bikalpo application number (`SELLER-2026-000001`)
  - consumers: none
  - A date range counts only orders in that range.
- Detail, in the mock's order:
  1. Header with area and Balance (minus what they owe).
  2. Customer Information (Customer, Owner, Phone, Area, Join Date) beside Business Summary (Total Orders, Pending, Cancel, Sales, Due).
  3. Purchase History: Order No, Date, Items, Amount, Due.
  4. Payment History: Invoice No, Order No, Date, Amount, Reference.
  5. Location: Call / WhatsApp / Website / Facebook, then the address with Open In Map.
  6. Action Panel.
- Due counts only orders that are invoiced or delivered (or have an invoice). Orders not billed yet show "—".
- Join Date = when added by hand or the first delivered order, whichever came first.
- Named POS sales count as orders, and their paid amount appears as a payment (receipt = invoice).
- Edit works only for hand-added customers. Online customers keep their account details.
- Disabled for now:
  - Deactivate: customers have no status column, so everyone is Active and the Status filter only has Active.
  - Record Payment, Send Reminder.
- Add Purchase opens POS.
- Customer invoices open in the same invoice viewer as Purchase Orders and Sales (Image, Print, PDF):
  - Online orders: the invoice numbers under the order in Purchase History, and in Payment History.
  - POS sales: the receipt number, shown in the same invoice layout (`invoiceDocument.getPosSale`).
- Shop subdomain: `/dashboard/customers/[id]` needed its own alias page under `app/(dashboard)`, like suppliers.

**Changed (2026-12-14 meeting): "build the customer pages like the supplier one":**
- Purchase History matches the supplier page: Order No | Items | Amount | Due | Action. The Date column is gone and Action (View) is at the end.
- Nothing in the row is a link: the order number is plain text, and the invoice numbers under each order are gone (invoices live inside the order). View opens the order detail; for a POS sale, which has no order page, View opens the receipt in the invoice viewer.
- Location: Website and Facebook appear only on the wholesaler's customer page (the customer is a retailer or wholesaler with a store). The retailer's customers are consumers, so they get Call and WhatsApp only.
- Still open: Payment History (left for later), and whether View should open a Purchase Order-style detail instead of the existing order pages.

## Feature 9: Follow page

Rules:
- A **retailer** can follow **wholesalers** only.
- A **wholesaler** can follow **other wholesalers**, not retailers.
- **Consumers can't follow** anyone.

Behaviour:
- The Follow button is on the wholesaler's **My Store** page.
- After following, a **card** for that wholesaler appears on the follower's **Following** page (retailer and wholesaler panels, same design). Clicking the card opens that wholesaler's My Store page.
- The card shows the fields from Rony's doc design. Lay the page out as in the doc.
- The followed wholesaler sees a **follower count** that goes up by one.

**Phase 8 built 2026-12-12** (user's answers the same day):
- Migration 0108 (applied, additive): `warehouse_follower` (follower_id, follower_type shop|warehouse, warehouse_id, created_at; one row per pair; can't follow yourself).
- API `warehouseFollow` (`packages/api/src/routers/warehouse-follow.ts`):
  - `status` (public): follower count, and whether the viewer can follow / follows.
  - `follow` / `unfollow`: retailer (shop owner or staff with the "Connected Suppliers" permission, network module) or wholesaler; the target must be a wholesaler.
  - `following`: the Following page data, with search, Type and sort.
  - `myFollowerCount`: for the wholesaler's own My Store.
- Consumers keep following retailers (`shop_follower`) as today: user chose to read Rony's rule as "consumers can't follow wholesalers".
- Follow button + follower count on the wholesaler's public store (`/w/[slug]`) and on the older shop-side storefront header (its Follow was on-screen only before). The wholesaler sees only the count on its own store.
- Wholesaler My Store shows "N followers" in the header (hover: retailers / wholesalers split).
- Following page in both panels (`/dashboard/following`, sidebar: retailer "Network" group, wholesaler "Network Stores" group), from Rony's mock:
  - search "Search followed stores...", Type (business category from the approved wholesaler application), Sort (Recently Followed, Oldest Followed, Name);
  - two cards per row (one on phones); card = image slider (auto every 4 s, swipe, dots, pauses on hover), name, area + district, category; tapping the card or a photo opens the store.
  - Slider photos = up to 5 photos of products the wholesaler stocks (user's choice; no store photo gallery exists). A wholesaler with no products shows its initial.
  - The mock's admin-controlled banner slider at the top is **left out** until an admin banner feature is built (user's choice).
- The mock has no Unfollow on the card; unfollow is from the store's Following button.

**Wholesaler → wholesaler made the same as retailer → wholesaler (user, 2026-12-12, after Phase 8):**
- Meeting check: Rony said the wholesaler's Following page is "same", a wholesaler can follow other wholesalers, and not retailers.
- Gap found: Phase 2 had replaced the wholesaler's Suppliers page with manual suppliers only, removing its "Warehouse Suppliers" tab. So a wholesaler had no page listing other wholesalers or opening their stores (where Follow is). The store's "Supplier connection required" button pointed at that list.
- Now the wholesaler has the retailer's two pages, built from the same code:
  - **Connected Suppliers** (`/warehouse/dashboard/connected-suppliers` and `[id]`, sidebar: Network Stores): the shared supplier list and detail with `portal="warehouse"`, `kind="connected"`. Data comes from `warehouse_warehouse_connection`; `helpers/supplier-pages.ts` reads either connection table (`supplierConnections`). Purchase rows open the wholesaler's PO detail. Website and Purchase open the supplier's store.
  - **My Warehouses** (`/warehouse/dashboard/warehouses`, sidebar: Purchase Management → Warehouses): the retailer's page moved into `components/features/suppliers/my-warehouses-view.tsx` and fed each portal's hooks. Connect Warehouse looks up by code/slug and sends Request Access; tabs All, Connected, Pending, Rejected / Disconnected. A wholesaler's Order button opens the supplier's store (W2W orders are placed there).
- The store page's "Go to My Warehouses", the product page's "Open supplier connections" and the old "Ordering page has moved" redirect now open My Warehouses. The first two link to the wholesaler site directly, because the main site sends a wholesaler on a dashboard path to the dashboard home.
- Checked: TechLand → Algoverse (the one active W2W connection) through the API, as Algoverse in the browser (My Warehouses with the pending TechLand request, the Connect lookup, Connected Suppliers, a detail, the store link), and the retailer's My Warehouses unchanged.

**Search by phone number or User ID (2026-12-14 meeting, built 2026-12-14 after the user approved a clickable preview):**
- The Following search box (both panels) still filters followed stores by name. A full phone number (01…, 8801…, +880…, matched on the last 10 digits of the account or application phone) or a User ID (the wholesaler application number, e.g. WAREHOUSE-2026-000002, any case, with or without hyphens) finds that one wholesaler, followed or not.
- API `warehouseFollow.find`: exact matches only (a partial number is a name search), approved and not banned wholesalers with a store page, never the searcher's own store, never retailers; the all-zero placeholder phone matches nobody.
- The result is the usual card plus a Following / Not following badge and the User ID; it opens the store, where Follow adds it to Following. No match: "No wholesaler with this phone number / User ID".
- Left for later (user's choice): replacing the Connect request-and-approve flow (My Warehouses) so that ordering from a followed store makes it a supplier.

**Before Phase 8:**
- The only follow table is `shop_follower` (`packages/db/src/schema/shop-follower.ts`), linking consumer → retailer shop.
- The consumer storefront has a working Follow and count (`customer.setShopFollow`, `components/storefront/retailer-storefront.tsx`). Rony now says **consumers can't follow**, so remove or hide that (confirm first, since it works today).
- On a warehouse storefront viewed by a retailer (`components/features/warehouse/warehouse-info-header.tsx` l.108–159), "Follow Warehouse" is local `useState` only and is never saved.
- Wholesaler My Store (`warehouse/.../store/page.tsx`) has no follower count. Retailer My Store shows a Followers stat (l.199) and a disabled Follow button (l.297).
- No "Following" page exists in either panel.
- Build:
  - a new `warehouse_follower` table (follower = shop or warehouse, followed = warehouse), migration needs the user's OK;
  - follow/unfollow API with the role rules;
  - the storefront button wired to it;
  - a Following page (cards → My Store) in both panels;
  - a follower count on wholesaler My Store.

## Feature 10: Estimates outside the salesman panel

What Rony said: "Keep estimates outside the salesman for now." They'll test the whole flow with **no employee accounts**.

- Put **Estimates** under the **Sales** group in the seller's side panel (wholesaler, and retailer if it applies), and let the seller create and send an estimate there with no salesman.
- The salesman panel's estimates stay. This adds a seller-side way in.

**Now:**
- `warehouse/.../estimates/page.tsx` (1799 lines) only reviews, approves and sends estimates. It filters by salesman and has no Create.
- `estimate.salesmanId` is **notNull** (`packages/db/src/schema/estimate.ts:36`). Creation goes only through `salesman.createEstimate` (`salesman.ts:1097`) from `components/features/estimates/salesman-estimate-form.tsx`.
- Needed:
  - make `salesmanId` nullable (migration, user's OK) and add a `createdBy` seller user;
  - a seller-side `createEstimate` procedure;
  - reuse the salesman estimate form on a seller route;
  - move the nav item. Sidebar: `components/dashboard/warehouse-sidebar.tsx` l.161 ("Sales Management" already holds "Estimate Management"; Rony wants it reachable under Sales and working with no salesman). Retailer sidebar `shop-owner-sidebar.tsx` l.143 has no estimates.
- Orders created from an estimate must still show as type "Estimate" on the Orders list.

**Built (2026-12-12). User's rules:** keep the sales panel for anyone who wants salesmen, nothing deleted; the seller must be able to do everything the sales panel does without one. Wholesaler first; retailer → consumer estimates later (retailers have no salesmen and an accepted estimate always becomes a wholesale order, so that is a new flow). The seller's own estimates follow the same 5% rule: above 5% waits in Pending until the seller approves.

What the sales panel does, and where the wholesaler now does it:
- Dashboard stats and upcoming orders → the wholesaler's own Dashboard and Orders (already there).
- Assign Shops list and shop detail → Customers list and detail (Phase 4).
- Estimates: create, edit, send, delete → **new** on the wholesaler's Estimates page (sidebar Sales Management → "Estimates", renamed from "Estimate Management").
  - "Create Estimate" opens `/warehouse/dashboard/estimates/create`: the sales panel's own form (`SalesmanEstimateForm`, `portal="warehouse"`), with every actively connected retailer and wholesaler as customers and the wholesaler's stock as the catalog.
  - The detail panel shows "Your Estimate" with Edit (`/estimates/[id]/edit`) and Delete for estimates the wholesaler made itself, until they become an order (Edit also stops at Rejected). A salesman's estimates stay his to edit.
  - The Salesman column and detail show "Direct" when there is no salesman (same word as the Orders list).
  - Approve / Reject / Send are the existing review actions.
- Accepting an estimate stays with the customer, as before.

Code: migration `0109_estimate_without_salesman.sql` (applied): `estimate.salesman_id` nullable, new `created_by` (backfilled from salesman_id). `salesman.ts` now exports the shared pieces (`loadEstimateCatalog`, `createEstimates`, `updateEstimateRecord`, `getAssignedShopSources` / `enrichAssignedShopSources`, where salesmanId null = the seller and all connected customers). `warehouse-estimate.ts` adds `getEstimateCustomers`, `getEstimateCatalog`, `createEstimate`, `updateEstimate`, `deleteEstimate`.

Checked as Algoverse: create for Shorno XYZ at 0% → Sent, "Direct"; edit to 10% → Pending Approval; Approve → Approved; Send → Sent; the salesman's estimate shows no Edit/Delete; Delete with confirm removed it (DB back to the one salesman estimate, no stray items); phone width fine. The retailer's estimate pages don't read the salesman.

**Estimate list and detail per the client's layout (2026-12-13):**
- List: no KPIs, no subheading; columns ID, Name, Item, Amount (৳), Status. Status words Waiting (sent), Accept (approved), Reject, Convert, plus Pending for an over-5% estimate awaiting approval (user's choice). Filters, Sent/Received tabs, Export and Create Estimate stay. A row opens the estimate.
- Detail is now a page (`/warehouse/dashboard/estimates/[id]`, `components/features/estimates/warehouse-estimate-detail.tsx`), replacing the side panel: Estimate Info (ID, Customer/Supplier, Phone, Reference = salesman or "Direct", Status), Product Breakdown (SKU, Product Name, Variant, Qty, Unit Price, Total), totals in the client's order (Coupon, Reward, VAT, Delivery and Shipping show ৳0: estimates don't record them), notes with Add Note while Pending, the Pending → Accept → Convert line with times, and Approve Estimate / Modify & Approve (change the discount) / Reject; then Send to Customer, Accept & Create Order for received ones, View Order once converted, Edit/Delete for its own.
- Product ID in place of SKU (client 2026-12-13): the detail's Product Breakdown and the Create/Edit Estimate product list and Estimate Items show the 13-digit Product Code (Product ID + 0 + size + Type, as on the order pages); Variant shows size · Type. An estimate becomes a New order, so a cylinder shows its New code. The product search finds a product by its code.
- Product naming on estimates (client 2026-12-13), wholesaler and retailer alike: each line reads "Product - Brand", then "- New" / "- Exchange" for LPG products only (LPG = the product's Type family); the size has its own place. Shared API helper `helpers/estimate-lines.ts`, web helper `estimates/estimate-line.ts`. Retailer's My Estimates list and Estimate Details (shop account) also show the 13-digit Product ID and size under each name.
- Checked as Algoverse with a 10% test estimate: Modify & Approve to 8% with a note, Delete from the header; test estimate removed. Phone width fine.

## Feature 11: Wholesaler Orders list

Wholesaler panel → Order Management.

- Title **"Order Management" → "Orders"**. Remove the subtitle line under it.
- **Remove the KPI cards.** Don't redevelop them. The order-type tabs already give the counts.
- Top-right **Dispatch / onboarding** shortcut buttons: keep for now (easy navigation).
- **Filter**: the purchase filter (Date range, Status, Name).
- Keep the order-type tabs (All, Direct, Salesman, Estimate, Pre-order).
- Remove the "Showing all order types…" text.
- **Columns**: Order ID, Customer, **Type** (in place of Date), Items, Amount, Status, Action.
- Fix the **Order ID** column. Fix the **Status and Action alignment**: there is no gap between Amount and Status.
- **Direct order** = an online order from a customer who has **no salesman assigned**. POS sales are not orders (they belong in Sales).
- **Mobile view**: same as the retailer Purchase Orders mobile view.

**Phase 1 part built 2026-12-12:**
- Title "Orders" with no subtitle; Dispatch Board kept at the top right.
- The 5 KPI cards and the description strip are gone, for every tab, not only All.
- Salesman, Estimate and Pre-Order tabs are still shown and still disabled.
- The API still returns `trend`/`trendSummary`. Drop them in Phase 5.

**Phase 5 built 2026-12-12:**
- Filter = the Purchase Orders filter: search, Date Range (Today, Last 7 days, This month, This year), Status, Name (every customer who has ordered). The Payment filter is gone (user OK'd).
- Columns: Order ID, Customer (+phone), Type, Items, Amount, Status, Action (View).
  - Order IDs no longer wrap.
  - Status has its own gap after Amount.
  - Long status labels wrap below 1280px.
  - Below 1280px the Type moves under the customer name, so all columns fit at 1024px.
- 30 rows a page with the Purchase Orders pager. Phone view follows Purchase Orders: short ID, type under the name, icon-only status, row tap opens the order.
- **Direct rule** (client): a "direct" order whose buyer has **no salesman assigned** (`customer_assignment` for this wholesaler).
  - A "direct" order from an assigned customer counts as **Salesman**: shown in the Type column and in the Salesman tab.
  - The Salesman tab is now enabled. Estimate and Pre-Order stay disabled.
  - Algoverse: Zenstore 4 Direct; Shorno XYZ + TechLand 8 Salesman.
- API `warehouse.getOrderOverview`:
  - New inputs `since` (Date Range) and `customer` (Name).
  - New outputs: `customers` list and per-row `type`.
  - Default limit 30.
  - `trend`/`trendSummary` removed.
- The order detail now shows the same type (Phase 6).

**Now** (`warehouse/.../order-management/page.tsx`, columns in `_components/order-columns.tsx`):
- Title and subtitle "{warehouse} · Review and manage retailer orders"; one top-right link, Dispatch Board.
- 5 KPI cards with sparklines; Salesman/Estimate/Pre-Order are disabled and marked "Coming soon" (l.100–145).
- Filters: search, Status, Payment, Date (All/Today/This Month). Then emoji source tabs with counts.
- Description strip at l.147.
- Columns: Order ID, Customer (+phone), Date, Amount, Status, Action (+ Salesman / Estimate ID / Advance… on other tabs). Add **Type** and **Items**, drop **Date**.
- 20 rows per page. Make it 30, like purchases.
- No mobile layout. Copy the `useIsMobile` approach from `purchase-order-list-view.tsx` (compact selects, fixed colgroup, short ID, icon-only status).
- "Direct" today = `order.orderSource='direct'` (`packages/api/src/routers/warehouse.ts:2828`). Rony's rule: online order whose customer has no salesman assigned. Check that `orderSource` is set that way when the order is placed.
- Filter: change Date to the purchase Date Range options, keep Status, add Name (customer). Payment filter isn't in Rony's list, so drop it (confirm).

## Feature 12: Wholesaler order detail

- Same structure as the retailer purchase order detail page.
- **Status**: the same **5 statuses** as purchase orders, no more. The status block sits where it sits on the purchase order detail.
- **Item breakdown** is the only section that changes:
  - Product ID, **Product Name + New/Exchange** (replaces the brand, e.g. "ACI" → "New"), **Variant** column (size, e.g. 5 kg), **Requested Qty**, **Approved Qty**, Price, Subtotal.
  - Before the order is accepted, the Approved Qty cell shows the **current stock** as **muted** text (not blurred; user clarified 2026-12-12), so the seller sees how much is in stock without reading it as an approved number. The column name stays "Approved Qty".
  - When the seller enters the approved amount, that number replaces the stock hint and stays fixed.
- Notes and the rest stay the same.

**Phase 6 built 2026-12-12:**
- Same order as the PO detail:
  1. Back + "Order #…".
  2. Order Information: Order Number, Order Ref, Customer (phone), Type, Order Date, Payment Account, Status.
  3. Item Breakdown with totals and the Note beside them.
  4. Invoice Progress (Requested/Approved/Invoiced/Remaining) beside the Payment Summary.
  5. Order Tracking.
  6. Actions.
  7. Order Invoice List, with the shared invoice viewer.
- Status and tracking come from the PO's own server helper (`purchaseOrderSummary`), so they are exactly the five PO statuses (Submitted, Accepted, Invoiced, Delivering, Delivered); Rejected shows in red.
- Item Breakdown: Product ID | Product Name - New/Exchange | Variant (size) | Requested Qty | Approved Qty | Price | Subtotal. The unit label no longer repeats the size.
- While pending, Approved Qty is an empty box showing the current stock as muted grey text (soft red if below the request), not blurred: the user clarified the client meant muted text.
  - Typing a number replaces the hint and recalculates the totals.
  - Leaving it empty approves the requested quantity, as before.
  - Accept/Reject and the `reviewOrder` logic are unchanged. After acceptance the approved number is fixed.
- Type follows the Phase 5 rule (Salesman when the customer has a salesman assigned). The old source badge component was removed.
- The seller's own note (approval note) is the textarea under the customer's note while pending, then shown read-only.
- Not changed: the retailer PO detail still shows "Brand + Variant". Rony's "ACI out, New in" was said about this page; ask before changing the retailer side.
- Paid Amount in the Payment Summary adds up the invoices' paid amounts, as on the retailer PO detail. So an order paid at order level (e.g. WO-…-3MNA) shows ৳0 paid there.

**Now** (`warehouse/.../order-management/[id]/page.tsx`):
- The status stepper "Order Tracker" is the **first** section (l.385). Move it to the PO detail position ("Order Tracking", `purchase-order-detail-view.tsx` l.428).
- Item columns (l.452): SKU, Product (+size), Requested, **Available**, Approved, Price, Total. The separate Available column folds into the blurred hint in Approved.
- While the order is pending, Approved is a number input capped at requested (l.522). `reviewOrder` sends `approvedQty`, and lowering it sets `requiresBuyerAcceptance`. Keep that logic. Change the display: a blurred stock number until the seller types.
- PO detail's Variant column shows "Brand + Variant" (l.300). Rony wants New/Exchange after the product name and Variant = size. Check whether the retailer PO detail should drop the brand too (likely the same rule, since Rony said "ACI out, New in").
- Count the statuses on the wholesaler stepper (`OrderFlowStepper`) and map them onto the PO's 5.

## Feature 13: Returns filter

- The retailer Returns list gets the same filter as purchases (Date range, Status, Name).
- Returns work hasn't started yet. Build this filter as part of it.

**Now:** there's no retailer returns page. The wholesaler returns page (`warehouse/.../returns/page.tsx`) has no filters (returned incoming orders, limit 50, 2 stats).

## Housekeeping from the meeting

- **Salesman panel not loading**: data got deleted, so the salesman panel pages don't load. Shorno said he'd fix it later.
- **Salesman login for Rony**: the email (from the retailer/warehouse Sales Team page) is the login, and the password is the same as the email. Shorno said he'd post it in the group.
- **Create Product**: Rony hasn't reviewed it yet.
- **Mobile price view** (the WhatsApp photo): Rony confirmed it's fine now.

## Open questions for Rony

1. Invoice preview: image or PDF? Keep a Download/Print button?
2. Supplier "Category": category of what (product category supplied, or a supplier type)? Where does it come from?
3. The block he struck out on supplier and customer detail. Confirm which one from the doc.
4. Follow card fields: answered by Rony's mock (2026-12-12). Still open: the admin banner slider at the top of Following.
5. Estimates for retailers too, or only wholesalers?
6. Approved Qty: if approved > stock, block it or warn?
7. Consumers following a retailer works today (storefront Follow + count). Kept for now (user read it as "consumers can't follow wholesalers"); confirm with Rony.
8. Wholesaler Orders filter: drop the current Payment filter (it isn't among his Date/Status/Name)?
9. Suppliers: one list holding both platform wholesalers (connected-suppliers) and manual suppliers, or keep two pages?
10. Retailer PO detail: drop the brand for New/Exchange there too, matching the wholesaler order detail?
