# Client review 2026-12-08: phased plan

Source: the meeting transcript the user pasted on 2026-12-08 (Rony bhai is Speaker 1 here). We do one phase at a time, check it in the browser, then move on.

## Status

| Phase | What | Size | Status |
|---|---|---|---|
| 1 | Quick UI fixes: Product Catalog header, list default 30, product detail labels and rules grid | S | Built and checked in the browser at 375px, wholesaler and retailer, 2026-12-08. Committed 18daca26 |
| 2 | Purchase Orders list and detail layout | S–M | Built and checked in the browser (retailer, 375px and 1280px), 2026-12-08. Committed 748d1b02; Rony's text list committed 3553f457. Open: delivery location wording, Qty on phone |
| 3 | Create Product: "Product Name" in place of Core identity, character limits, seller permissions | M–L | Committed 44b78222; wording follow-up 3553f457. Variant/attribute limit moves to Phase 6 |
| 4 | Catalog Add locks the identity fields; seller-created product goes to admin as an approval request | M | Built and tested end to end 2026-12-09 (retailer → admin approve). Committed e84ff355 |
| 5 | Admin Inventory Rules: one page, types as columns, admin ON/OFF governs the seller | M–L | Built 2026-12-09 from the client's rules doc. Migration 0107 applied; checked in the browser (rules page desktop + 375px, Gas product form, Variant Attributes). Committed d3aba938; chip editor for attributes e5ad5a01 |
| 6 | Variants and their attributes defined per type (Type → New/Exchange/Refill, Size → S/M/L/XL) | L | Admin side built with Phase 5 (Variant Attributes page, type's Variant List). Open: attribute options at add-to-cart |

---

## Phase 1: Quick UI fixes

**Seller Product Catalog page** (retailer `app/shop/(management)/dashboard/product-catalog/page.tsx`, wholesaler `app/warehouse/(management)/dashboard/catalog/page.tsx`)
- Keep the "Product Catalog" title. Remove the description ("Browse available products and add them…") and the overview (stat cards).
- Default rows per page: 30 instead of 10 (retailer) or 20 (wholesaler), on desktop and mobile.

**Seller product detail** (Pricing section in `components/features/product/catalog-product-detail.tsx`, around lines 1170–1240)
- Cylinder pricing headers become **Purchase | Exchange | New**. "Purchase (Exchange)" becomes "Purchase". "Sales (Exchange)" becomes "Exchange". "New Cylinder Price" becomes "New". A "Sales" header may span Exchange and New.
- "Sold (This Month)" becomes "Sold".
- The "Inventory & Product Rules" section on the detail page breaks on mobile. Lay it out in the same two-column `RulesGrid` that Create/Edit Product uses (`product-rules-grid.tsx`).

Done when the retailer and wholesaler catalog and product detail pages look right at mobile width.

**Built 2026-12-08:**
- `CatalogPageHeader` description is now optional. Both seller catalog pages render the title only.
- Default rows: 30, with page-size options 10 / 30 / 50.
- Seller Pricing headers are Purchase / Exchange / New, using a single header row (no "Sales" group header; easy to add if Rony wants it). Variant Stock "Sold (This Month)" became "Sold". The data is still this month's, and the header tooltip says so.
- The Inventory & Product Rules section on product detail uses the shared `RulesGrid` / `RuleCell` from `product-rules-grid.tsx`: two columns at every width. This applies to the admin view as well.
- Admin's own Pricing table (Exchange Price / New Cylinder Price) is unchanged. Rony's comments were about the seller view.

## Phase 2: Purchase Orders list and detail

**List** (`components/features/purchases/purchase-order-list-view.tsx`, shared by retailer and wholesaler)
- Remove the description under the "Purchase Orders" title.
- Make Date Range the first filter.
- Rename "Purchase Performance Overview" to "Overview". Default it to **Yearly**, meaning the last 12 months back from today (not the calendar year). Check what `useOverview("year")` returns on the API side.
- The three quick-action buttons break on mobile. Shorten their labels: "Create Purchase" → **Purchase**, "Pay Supplier" → **Pay**, and the third ("Add Supplier") → probably "Supplier" (to confirm).
- Unclear: Rony started to say "remove order placed…" and was cut off. Ask what it refers to. It may be the "Last Order Status" block.

**Detail** (`purchase-order-detail-view.tsx`, `purchase-order-notes.tsx`)
- The Note spans the area between Subtotal and Grand Total.
- Upload Proof sits level with the Payment Summary.
- The Payment Summary takes the same width as the Subtotal → Grand Total block, left and right combined.

Rony said he would send a text list of the remaining purchase issues. Fold it into this phase when it arrives.

**Built 2026-12-08:**
- List: the description is gone, Date Range is the first filter, and the panel is titled "Overview" and opens on Yearly. The buttons read Purchase / Pay / Supplier.
- "Yearly" now means the 12 months up to and including this one, e.g. Jan '26–Dec '26 in December 2026, in `overviewPeriods` (`packages/api/src/routers/helpers/purchase-order-board.ts`). The chart labels carry the year. The Due % compares against the 12 months before.
- Detail: the Note sits inside Product Details, left of Subtotal → Grand Total; on mobile it comes after the totals. Upload Proof is its own panel, level with Payment Summary. Payment Summary and the totals block share one 20rem right-hand column, so their edges line up. `PurchaseOrderNotes` takes `part="note" | "proofs"`.
- The retailer and wholesaler share these components. Only the retailer pages were clicked through.
- "Remove order placed…" turned out to be the description line, already gone.

**Rony's text list (built 2026-12-09, not committed yet):**
- List:
  - Last Order Status removed.
  - 30 rows a page.
  - Figures use the app font, not monospace. Consolas drew the 0 slashed and the ৳ heavy, probably his "front (font) may be an error".
  - Purchase opens the manual purchase (retailer *Manual Purchase / Add Stock*, wholesaler *Quick Purchase*). Pay stays on Payable (it has the Pay Supplier form). Supplier opens the retailer's *My Warehouses* (connected wholesalers); the wholesaler's stays on Suppliers.
- Detail (phone):
  - Product table: "Product Name - Size" with the Product Code under it, then the Type (New / Exchange, `orderLineSaleType`), then the rate with "× qty" under it. Desktop unchanged.
  - Order Tracking: step on the left, date on the right (`OrderFlowStepper splitOnMobile`).
  - Buttons: Invoice / Payment / Cancel / Receive / Call in one row. Invoice opens the invoice when there is one, otherwise scrolls to the list.
  - Invoice list: a view icon before the status opens the invoice (lines, qty, rate, total). An undelivered invoice shows its OTP under the status; other OTPs stay under Order Tracking. The summary now returns each invoice's `lines` and `createdAt`.
- Checked as retailer at 375px and 1440px. The wholesaler has no purchase orders to open. No order had an OTP, so the OTP cell is unseen.
- Open: "writing address and list select" for the delivery location (unclear), and whether Qty belongs in the phone product table.

## Phase 3: Create Product, "Product Name"

Decision: the "code/core product" is no longer a separate concept for users. **Each product is a real product.** Keep the `core_product` table under the hood (one core identity per product) so that grouping several products under one code product stays possible later ("keep it so we don't get stuck in the next step").

- The same Create Product page and behavior for admin, retailer and wholesaler (`product-form.tsx` for admin; `store-identity-picker.tsx` / `store-catalog-identity.tsx` + `product-catalog/add/[coreProductId]` for sellers).
- Rename the "Core identity" field to **Product Name**. It's free text and must be unique.
  - While typing, show matching existing names as a hint ("this product exists / is already in your store"). An exact existing name can't be taken, so the suggestions are for information only. Previous products must not be selectable as the new product.
- Seller permissions: **cannot create Type or Category** (select only). **Can search-or-add Sub category** and type the Product Name. Admin can create everything.
- Character limits, enforced in the inputs and in the API (zod):
  - Type, Category, Sub category: **12**
  - Product Name: **25**
  - Variant and attribute names: **12**
- Admin "Products" page (Type / Category / Sub category / Product tabs; `core-product-table.tsx`): keep the list, active/inactive and details. **Remove its "Create Product" button** (`NewCoreProductDialog`).
- The seller "Create Product" button goes straight to the Create Product page.

### Built (2026-12-08)

- Product Names are unique **across the whole platform** (Rony's answer), compared without case or extra spaces. The DB column was already unique; the API adds the case-insensitive check (`product.ts` create, `admin-core-product.ts`, `helpers/store-catalog.ts`).
- Limits live in `packages/db/src/catalog-name-limits.ts` (shared by web and API). The API checks them through `assertCatalogNameLength`, only when a name is created or renamed, so older long names stay valid until someone edits them. Category "Computer Components" and four sub categories are already over 12.
- The Product Name picker (`SearchCreateCombobox existing="hint"`) lists matches only as greyed hints: "In your store" for the seller's own products, otherwise "Already exists". An exact match shows "“X” already exists" and offers no Add. The input stops at the limit and shows a counter.
- **Retailer and wholesaler Create Product is one page, like admin** (`store-new-product-form.tsx`, at `…/add/new`). Type, Category, Sub category and Product Name sit at the top of the full form (brands and Variant Table, description, Inventory & Product Rules, delivery). The typed name is kept on the page; Save draft / Publish first saves the name (store-only), then the product. Brands open once a category and name are entered. The form's setup for an unsaved name comes from `getShopDraftConfiguration` / `getWarehouseDraftConfiguration` (`storeDraftConfiguration`, nothing written), and a new size or variant is scoped by category until the name exists.
- A seller name that clashes with an admin product says to add it from the Product Catalog. If a save fails after the name was saved, the retry reuses that name.
- Admin Products page: the Create button and `new-core-product-dialog.tsx` are gone. The admin dialogs for Type, Category, Sub category and Product cap their name inputs.
- The retailer sidebar's Create Product now opens `/dashboard/product-catalog/add/new` (the wholesaler's already did), and the old `/dashboard/products/create` redirects there.
- Checked in the browser as retailer, wholesaler and admin (1440px). A full save was tested once as retailer and once as wholesaler (2026-12-08/09); both saved the name, then the brand product as a draft, and opened its page. The test rows were then deleted.
- Committed 44b78222.
- Follow-up (2026-12-09): the remaining "Core Product" / "Core Identity" wording on retailer, wholesaler and admin pages, toasts and seller-facing API errors now says Product / Product Name. The unused legacy `components/products/step-*` and `request-setup-modal` were left as they are.

## Phase 4: Catalog Add locks, seller approval request

- Adding from the catalog ("Add" on a catalog row) pre-fills **Type, Category, Sub category and Product Name, locked**. A seller can't change them, because otherwise the system can't track open orders. The seller still adds brand, variants and pricing.
- A product the seller creates from scratch (not from the catalog):
  - shows in the seller's own store at once (store-only),
  - sends the **full product** (not just the sub category) to admin as an approval request,
  - after admin approves it, joins the platform catalog and becomes eligible for open orders.
- Check what `catalog-approval-request.ts` and the store-only core identity already do before building.

### Built (2026-12-09, not committed)

- **Catalog Add is locked.** The retailer and wholesaler Add pages show Type, Category, Sub category and Product Name as locked fields ("Set by the Product Catalog. Add your brand, variants and prices."). The editable pickers there are gone; Create Product keeps them.
- **Seller product → admin request.** The first save of a product the seller created (`creator_source` shop/warehouse, their own) adds one `core_product` request with `payload.coreProductId` (`requestStoreProductApproval` in `helpers/store-catalog.ts`). One request per product, whatever the answer. The seller sees a "Sent to admin for approval" notice. The product is in their store at once, as before.
- **Admin review.** Setup Requests shows the seller's brand products live (name, brand, status, variants) and its Product ID. No Edit for these: approve as is, because a new name or category would change the Product Code.
- **Approve** moves the product into the catalog (`creator_source` → admin, image from the seller's first brand product when it has none), so every seller can Add it. Open orders need catalog brand products, so admin sets those up from Products (the approved request links there), as for any catalog product. **Reject** leaves it in the seller's store only.
- Products sellers created before this get their request on their next save.
- Checked: Catalog Add is locked (retailer, Aygaz LPG Cylinder).
- Tested end to end on 2026-12-09:
  - The retailer created "Test Save Cylinder" (Bashundhara, New 12 KG) and saw "Sent to admin for approval". One pending request was created.
  - Admin saw the brand product and Product ID 02020001, with no Edit, and approved it. The product moved to `creator_source` admin and took the seller's image.
  - "Open in Products" opened its admin page, which had 0 catalog brands and "Add Brands".
  - All 9 test rows were then deleted, and the row counts match.
- Still there: the older "Request Product" button on the Product Catalog and the wholesaler's "New Product Name" request. They overlap with Create Product now.

## Phase 5: Admin Inventory Rules (one page, type-wise)

Today there are "Advanced Product Rules" (`admin/product-rule-settings`, rules as columns, types as rows, available + default per rule) and the Inventory Rules shown in Create Product.

- Merge these into one admin Inventory Rules page.
- Transpose the layout: **each product type is a column; each rule is a row.**
- Rows, from Rony's doc: Variant list, Return, Empty Return, Expiry tracking, Inventory count (one or more units), Loose inventory (optional).
- Semantics:
  - If admin turns a rule **ON** for a type, the seller can turn it on or off for their product.
  - If admin turns it **OFF**, the seller sees it but can't turn it on (view only).
  - This governs sellers and admin alike.
- The two-column Inventory Rules section in seller Create Product reads from this page.

### Built (2026-12-09), from the client's rules doc

The client's doc has three tables: rules × type, variant attributes, and the Inventory Count / Inventory Loose Unit lists.

- `admin/product-rule-settings` is now **Inventory Rules** (sidebar renamed; "Advanced Product Rules" is gone).
  - Columns are product types; rows are the doc's eight rules: Variant List, Empty Return, Expiry Tracking, Inventory Count, Loose Inventory, Minimum Order, Conversion, Delivery Charge.
  - Variant List, Inventory Count and Loose Inventory are chips with "+ Add" (no limit). An empty Variant List or Inventory Count allows any; an empty Loose Inventory means off.
  - Minimum Order is two checkboxes, Unit and Order (none ticked = off). Delivery Charge is Inventory or Order.
  - Saved with `adminProductType.updateInventoryRules`, which also keeps the older switches in step (`returnablePackAvailable`, `expiryAvailable`, `conversionAvailable`, `inventoryLooseUnitAvailable`, `minimumOrderAvailable`).
- New columns on `product_type_rule_setting` (migration `0107_type_inventory_rules.sql`): `variant_attributes`, `inventory_units`, `loose_units`, `minimum_order_basis`, `delivery_charge_basis`. The migration carries today's behaviour over: loose kg where loose was on, LPG gets Type/Size and Cylinder.
- Units from the doc: Case added to Inventory Count, Cylinder added to Loose Inventory. The doc's examples (1, 2, 5 PCS…) show under each unit in "+ Add".
- Shared rule logic in `packages/db/src/inventory-rules.ts` (`inventoryRulesFrom`, `applyInventoryRules`, delivery methods per basis).
- Product forms (Catalog Add, Create Product, admin Products new/edit, retailer and wholesaler product edit) read the type's rules:
  - A rule admin turned OFF shows greyed with "Off for this product type" and can't be ticked.
  - The Variant Attribute, Inventory Unit and Loose Unit lists offer only the type's choices.
  - Delivery Cost Counting offers Inventory methods (per product/unit/kg/litre/box, volume) or Order methods (fixed per order, area), plus Free.
  - Minimum Order shows "Per unit / per order".
- The server applies the same rules on every product save (admin configure, shop/warehouse configure, product create/update, shop/warehouse product edit), so a product can't keep a rule admin turned off.

Interpretations to confirm with Rony:
- Minimum Order Unit / Order: the minimum is counted per unit or per order. Checkout does not yet enforce a per-order minimum.
- Delivery Charge Inventory / Order: which delivery methods belong to each.
- Return Policy, Damage and Batch tracking are not in the doc. They stay the seller's choice.

## Phase 6: Variants and attributes per type

**Admin side built with Phase 5:** `admin/variant-attributes` lists each variant and its attributes (add, edit, remove). "Add the client's list" adds the doc's entries (Type, Size (Fashion), Weight, Pack, Size, Colour, Size (Footwear), Brand, Storage, Quality) and merges options. A type's Variant List picks from these. Still open: showing a variant's attributes as options when a product is added to cart (the variant model change below).


- Admin defines variants (Type, Size, Color, Storage, Brand, Quality…) and each variant's attributes. Examples: Type → New, Exchange, Refill. Size (fashion) → S, M, L, XL.
- The type's rule column (Phase 5) picks which variants apply, through an "+ Add" button with a dropdown. There's no hard limit on the admin side. Product Create currently allows at most 2.
- When a product is added to cart, the system shows that variant's attributes as options.
- The current model is the fixed variant definition in `packages/db/src/variant-definition.ts` (containers, size, unit). This phase is a model change, so design it before coding.
- **Needed first:** the client's admin doc, the "Product" tab at the bottom. It has the variant/attribute table Rony showed on screen.

---

## Open questions for the client

1. Can two brands share one Product Name (e.g. "LPG Cylinder" from Bashundhara and Omera), or does every brand need its own name? This decides what "unique" means.
2. Existing names longer than the new limits (e.g. old core identities that carry the brand name): leave them, or shorten them now?
3. "Remove order placed…" on the Purchase Orders list: what exactly?
4. The third quick action's short label: "Supplier"?
5. Does the 30-row default apply only to the Product Catalog, or to every list?

## Not for this project

Two stretches of the transcript seem to belong to other work Rony was doing during the call. Confirm before acting on them:
- A desktop app installer that should force an update popup before use and stay logged in after the installer is deleted.
- A match/room "Problem only" filter: drop the slot-number error, and keep green/yellow/red with the filter persisting across rooms.
