# Changes of 22 December 2026: before and after

The 14 small items from the 21 December meeting with Rony. The full list is in
[client-review-2026-12-21.md](../client-review-2026-12-21.md).

**W** = wholesaler portal, **R** = retailer portal.

To open the pages yourself (port 3000 is used by another project, so this runs on 3101):

- Retailer: http://shop.bikalpo.localhost:3101
- Wholesaler: http://warehouse.bikalpo.localhost:3101

| # | Change | Where to look |
|---|--------|---------------|
| 1 | Items column in place of Type | W → Sales |
| 2 | Held sales in one row on a phone | W + R → POS |
| 3 | Four product cards on a phone, swipe for more | W + R → POS |
| 4 | Paid box and Outstanding Balance | W + R → POS |
| 5 | POS moved from the sidebar to the Daybook | W + R → Daybook → Quick Entry |
| 6 | 30 rows on every list | W + R → all lists |
| 7 | Purchase Orders: overview hides on a phone while searching | W + R → Purchase Orders |
| 8 | Order List laid out like the wholesaler's | R → Order List |
| 9 | Sales laid out like the wholesaler's | R → Sales |
| 10 | A return is made from an invoice only | W + R → Create Return |
| 11 | No stock numbers in the wholesaler's store | R → a wholesaler's store |
| 12 | Camera button for the store picture | W + R → My Store |
| 13 | Bill: account list and supplier list fixed | W + R → Daybook → Bill |
| 14 | Bank Account and Online Banking accounts | W + R → Finance → Categories |
| 15 | POS Order details without cards inside cards | W + R → POS |
| 16 | Number cards hide on a phone while searching | 20 more list pages, W + R |

---

## 1. W Sales: Items instead of Type

- **Before:** the third column was Type (POS, Order, Salesman).
- **After:** the third column is Items, the number of products on the invoice. The Type filter is still there. The export file has both.

| Before | After |
|---|---|
| ![](images/01-w-sales-items-before.jpg) | ![](images/01-w-sales-items-after.jpg) |
| ![](images/01-w-sales-items-phone-before.jpg) | ![](images/01-w-sales-items-phone-after.jpg) |

## 2 and 3. POS on a phone

- **Before:** held sales took two or more rows, and all product cards were listed down the page, so the selected product was far below.
- **After:** held sales stay in one row and four product cards show. Swipe sideways for the rest. The selected product shows without scrolling. The computer view is unchanged.

| | Before | After |
|---|---|---|
| Retailer | ![](images/02-pos-phone-top-before.jpg) | ![](images/02-pos-phone-top-after.jpg) |
| Wholesaler | ![](images/03-w-pos-phone-top-before.jpg) | ![](images/03-w-pos-phone-top-after.jpg) |

## 4. POS: Paid box

- **Before:** only Reference, no Paid box.
- **After:** Paid and Reference side by side, with Outstanding Balance below, as in the client's POS.pdf.

How it works:

| Paid | What happens |
|---|---|
| Empty | Counts as paid in full |
| Less than the total | The balance shows in amber and the sale can't be completed (POS has no due) |
| More than the total, cash | The balance is negative and shows the change to give back |
| More than the total, bank or online | The sale can't be completed |

| Before | After |
|---|---|
| ![](images/04-pos-paid-before.jpg) | ![](images/04-pos-paid-after.jpg) |

## 5. POS moved to the Daybook

- **Before:** POS was in both sidebars.
- **After:** it is gone from both sidebars, and Quick Entry on the Daybook has a POS button. The Quick Entry labels used to run over each other; that is fixed too.

| | Before | After |
|---|---|---|
| Retailer | ![](images/05-r-daybook-sidebar-before.jpg) | ![](images/05-r-daybook-sidebar-after.jpg) |
| Wholesaler | ![](images/05-w-daybook-sidebar-before.jpg) | ![](images/05-w-daybook-sidebar-after.jpg) |

## 6. 30 rows on every list

- **Before:** lists showed 10, 20 or 25 rows.
- **After:** 30 rows. Lists with a rows box offer 30, 50 or 100.
- This covers products, pricing, sales, orders, invoicing, stock, damage, adjustments, delivery, sales team, support, referrals and item requests. The admin setup tables that share the same rows box changed too. Other admin lists did not.

| Before | After |
|---|---|
| ![](images/06-w-products-30-before.jpg) | ![](images/06-w-products-30-after.jpg) |

## 7. Purchase Orders: overview hides on a phone while searching

- **Before:** on a phone, search results sat far down the page, below the overview.
- **After:** on a phone, the overview hides while there is text in the search box, so the results show near the top. Clear the search and it comes back. On a computer the overview always stays.
- Correction: the first version of this change removed the overview completely. That was a mistake and it is back.

| Phone, before | Phone, not searching | Phone, searching |
|---|---|---|
| ![](images/07-po-phone-before.jpg) | ![](images/07-po-phone-after.jpg) | ![](images/07-po-phone-search-after.jpg) |

| Computer, before | Computer, after |
|---|---|
| ![](images/07-po-desktop-before.jpg) | ![](images/07-po-desktop-after.jpg) |

## 8. R Order List

- **Before:** four number cards, page tabs, one status filter and six columns.
- **After:** search, Date Range, Status and Name filters, as in the wholesaler's Orders. Five columns: Order ID, Customer, Qty, Amount, Status. Click a row to open the order.
- The page tabs are gone; a Dispatch Orders button is at the top.
- Customer now shows the buyer's account name. It used to show the delivery name.

| Before | After |
|---|---|
| ![](images/08-r-orders-before.jpg) | ![](images/08-r-orders-after.jpg) |
| ![](images/08-r-orders-phone-before.jpg) | ![](images/08-r-orders-phone-after.jpg) |

## 9. R Sales

- **Before:** four number cards, six filters and eight columns. Online sales could not be opened.
- **After:** the same layout as the wholesaler's Sales: Invoice, Customer, Items, Total, View. Click an online sale to see its invoice. An amber total means money is still due.
- The payment-method filter and the from/to dates are gone, to match the wholesaler's filters.

| Before | After |
|---|---|
| ![](images/09-r-sales-before.jpg) | ![](images/09-r-sales-after.jpg) |
| ![](images/09-r-sales-phone-before.jpg) | ![](images/09-r-sales-phone-after.jpg) |

## 10. Create Return: invoice only

- **Before:** "Return from" offered Invoice, Order or No reference.
- **After:** only Invoice. Picking an invoice fills in the supplier. Returns saved earlier from an order or without a reference still open.

| Before | After |
|---|---|
| ![](images/10-create-return-before.jpg) | ![](images/10-create-return-after.jpg) |

**No blank page (Rony's two marked pictures, evening of 22 December).** Before an invoice is picked, the page was empty below the Invoice box. Now the whole form shows from the start: items, note, attachment, subtotal and buttons. Confirm or Save Draft without an invoice says "Choose an invoice first".

| Before | After |
|---|---|
| ![](images/10-create-return-after.jpg) | ![](images/10-create-return-blank-after.jpg) |

Phone, after:

<img src="images/10-create-return-blank-phone-after.jpg" alt="Create Return on a phone" width="300" />

**Fully returned invoices are hidden.** An invoice where everything already went back used to stay in the list and showed "Ordered 0". It is now left out. In the test shop the list went from 15 invoices to 12.

![](images/10-create-return-invoice-list-after.jpg)

## 11. Wholesaler's store: no stock numbers

- **Before:** every product showed "N in stock" with a coloured dot.
- **After:** no stock number or colour. Ordering a product that has no stock is a separate item (19) and is not done yet.

| Before | After |
|---|---|
| ![](images/11-w-store-stock-before.jpg) | ![](images/11-w-store-stock-after.jpg) |

## 12. My Store: camera button

- **Before:** no way to add a store picture on this page.
- **After:** a camera button on the picture. The new picture shows on My Store, on the store's page, and first on Follow.
- Retailers: the page now shows the shop's existing logo. A new picture replaces that logo everywhere.

| | Before | After |
|---|---|---|
| Wholesaler | ![](images/12-w-my-store-before.jpg) | ![](images/12-w-my-store-after.jpg) |
| Retailer | no picture taken | ![](images/12-r-my-store-after.jpg) |

## 13. Daybook → Bill

- **Before:** the account list was cut off and started with "Furniture", which is not an account in Finance. The supplier list had sample names such as ABC Supplier.
- **After:** the account list opens in full, starts empty, can be searched, and holds only accounts from Finance. The supplier list has no sample names and includes online suppliers (Algoverse here).

| | Before | After |
|---|---|---|
| Accounts | ![](images/13-bill-accounts-before.jpg) | ![](images/13-bill-accounts-after.jpg) |
| Suppliers | ![](images/13-bill-suppliers-before.jpg) | ![](images/13-bill-suppliers-after.jpg) |

## 14. Finance accounts

- **Before:** Bank Account was far down the list, and there was no Online Banking.
- **After:** both sit right after Cash on Hand. The existing Bank Account is reused, so there is no second one. "Cash on Hand" was already listed twice for Shorno Shop; that is not changed.

| Before | After |
|---|---|
| ![](images/14-finance-categories-before.jpg) | ![](images/14-finance-categories-after.jpg) |

## 15. POS: Order details without cards inside cards

This one was asked for after the first 14.

- **Before:** the product list was a bordered box with its own "Current sale" header, inside the bordered Order details card. The price broke onto two lines.
- **After:** one card split into sections by full-width lines: title with Clear, products, customer, totals on a light tint, then payment. No box sits inside another. The second header is gone and the price stays on one line. The phone uses the same layout.

| | Before | After |
|---|---|---|
| Retailer | ![](images/15-pos-cart-before.jpg) | ![](images/15-pos-cart-after.jpg) |
| Wholesaler | ![](images/15-w-pos-cart-before.jpg) | ![](images/15-w-pos-cart-after.jpg) |
| Phone | ![](images/15-pos-cart-phone-before.jpg) | ![](images/15-pos-cart-phone-after.jpg) |

## 16. Number cards hide on a phone while searching

The Purchase Orders rule (item 7), now on the other list pages with number cards.

- **Before:** the cards stayed above the list while searching on a phone, so results were far down.
- **After:** the cards hide while there is text in the search box and come back when it is cleared. On a computer they always stay.

| Portal | Pages |
|---|---|
| Both | Products, Damage, Stock, Expenses |
| Retailer | Dispatch Orders, Receivables |
| Wholesaler | Carton Tracking, Unit / Carton, Low Stock, Inventory category, Connected Stores, Sales Team, Delivery Management, Delivery Team, Rider Assignment, Assign Orders |

| | Not searching | Searching |
|---|---|---|
| R Products | ![](images/16-r-products-phone-idle.jpg) | ![](images/16-r-products-phone-search.jpg) |
| R Damage | ![](images/16-r-damage-phone-idle.jpg) | ![](images/16-r-damage-phone-search.jpg) |
| W Delivery Team | ![](images/16-w-delivery-team-phone-idle.jpg) | ![](images/16-w-delivery-team-phone-search.jpg) |
| R Dispatch Orders | ![](images/16-r-dispatch-phone-idle.jpg) | ![](images/16-r-dispatch-phone-search.jpg) |

Two search problems were found and fixed on the way:

- **W Low Stock:** typing one letter reloaded the page body and the search box lost its place. The list now stays while the new results load.
- **R Dispatch Orders:** the page was wider than a phone, so the search box was off the screen. It now fits.

Left as they are:

- **W Inventory** already shows only the results while searching.
- **W Delivery Areas:** today's plan and the weekly schedule sit between the cards and the search, so hiding the cards would only make the page jump.

---

## What was checked

- Type check of the web app passes, and no API source file has a type error.
- Tested in the browser: Paid with too little, too much in cash and too much by bank; search and filters on R Order List and R Sales; opening an online sale; picking an invoice for a return; swiping in both POS screens; the Bill lists; the retailer's camera upload.
- Unit tests: 611 pass and 3 fail. The 3 failures are in code these changes don't touch (owner price list, open-order deadline, POS total calculation).
  The tests ran before the last three small edits: the Quick Entry button widths, the Bill account search and the shop logo on My Store. The type check ran after them.
- The wholesaler POS sometimes logged a page-load warning because of the cashier name under the title. Fixed together with item 15.
- Seen, cause not found: while pages were being rebuilt, a wholesaler page sometimes failed its first load with "No QueryClient set" from the sidebar. It showed on the first load after a code edit and not in repeated loads without edits.

**Not tested:**

- No real POS sale was completed and no bill was saved, because the test system uses the live database.
- The wholesaler's picture upload was not run, because Algoverse has no picture to put back. It uses the same button as the retailer's.

**Written to the live database during testing:**

- The Online Banking account, plus Bank Account and Online Banking payment accounts for the businesses whose finance pages were opened.
- Shorno Shop's logo was uploaded again. It is the same picture at a new address.

## Choices to confirm

1. Number cards were removed from R Order List and R Sales, as Rony asked. Purchase Orders keeps its overview (see item 7).
2. In POS, Paid below the total can't be completed.
3. The new account is called "Online Banking". Rony said both "Online Banking" and "Online Payment".

## Still needed from Rony

- The two WhatsApp pictures about returns.
- The document for the R Order List and Sales columns. The wholesaler's columns are used until then.
