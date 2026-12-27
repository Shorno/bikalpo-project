# Client review 2026-12-23 (Rony)

Every request in the meeting transcript, checked against the code at bed13eb7. Code reading only: nothing was run in the browser.
The transcript has no date; 2026-12-23 is assumed from what it mentions.

"W" = wholesaler, "R" = retailer. Sizes: XS, S, M, L. Work goes top to bottom, one item at a time.

Client documents used, only where the transcript points to one:
- **Retailer** and **Wholeseller** Google Docs: the sidebar list (section 11 in R, 14 in W) and the yellow marks.
- **Consumer** file, which holds the Financial Overview design: **not found** in the Drive we can read. See "Needed from Rony".

## A. Small changes: done 2026-12-24

Before and after: [changes-2026-12-24](changes-2026-12-24/README.md).

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 1 | All lists with the shared filter box, phone | Less empty space above and below the search and the "All" dropdowns | Search and dropdowns are 44px high, with a label above each and 16px under the search (`catalog-layout.tsx:83-139`, `product-catalog-table.tsx:614-645`). One shared change covers 19 screens | XS |
| 2 | Lists, phone | Filters always together in the row under the search. Never one of them beside the search | Shared filter box already does this. W Invoicing has its own filter bar: 2 dropdowns, then status tabs (`invoicing/page.tsx:260-340`). Move it to the shared box | S |
| 3 | List footers, W + R | Every list has the same footer, with the same Previous / Next | Four versions, see the table below. Make one shared footer and use it on every page in the table | S |
| 4 | Finance sidebar, W + R | Only these: Financial Overview, Transactions, Receivable, Payable, Accounts, Ledger, Profit & Loss, Balance Sheet | Also shows Income, Expenses, Cash Collection, Categories and Trial Balance (`shop-owner-sidebar.tsx:207-261`, `warehouse-sidebar.tsx:293-350`). R Income is "Coming Soon"; W Income and both Cash Collection links have no page | XS |
| 5 | Reports sidebar, W + R | Only these: Sales, Purchase, Profit & Loss, Account Receivable, Account Payable | R has these five plus an index page. W has Inventory, Supply, Purchase and Team Performance instead, all placeholders | XS for the links; the W pages come with item 12 |
| 6 | Finance → Accounts, W + R | The list of accounts, including the short/over balance account that Close Day uses | The Accounts link opens "Coming Soon". The real list is the page called Categories. Point Accounts at it and rename it | XS |

Footers before the change (item 3):

| Page | Footer |
|------|--------|
| W Invoicing | "Showing 1–30 of N", first / previous / page numbers / next / last |
| R + W Estimates | "Page 1 of 3 · N estimates", previous / next |
| R + W Sales | "1-30 of N", then "1 / 3", previous / next |
| R Orders, R Delivery, W Order List | "N orders", and "1 / 3", previous / next only when there is more than one page |
| R + W Purchase Orders | "Click any order to view details and track it.", and the same pages |
| R + W Purchase Return and Sales Return | No footer and no pages at all |

## B. Medium changes

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 7 | Finance pages, phone | Fewer columns and simpler filters | Transactions already uses cards on a phone. Ledger (900px wide), Receivable (820px), Profit & Loss and Balance Sheet (680px) scroll sideways. Payable squeezes 4 columns. Max 5 columns, as on every list. **Done 2026-12-27** (changes-2026-12-27-item-7-finance-phone) | M |
| 8 | Consumer → My Orders and order detail | Bring in line with the new order pages, but simpler and nicer than the business screens. Order information and items; no payment details block | Old design: 5 icon-only tabs on a phone, cards with small product boxes, and a detail page with a Payment box (`order-tabs.tsx`, `order-card.tsx`, `order-detail-client.tsx:538`) | M |
| 9 | Detail pages of the yellow-marked lists, W + R | Shorno checks each one: is any information missing or wrong? | Browser check, page by page. List below | M |
| 10 | **Sales → Finance** | Orders and sales must reach Transactions by themselves. Today only manual entries do | See "What reaches finance today". Consumer orders, wholesaler orders, customer payments, due collection and sales returns write nothing. **Built 2026-12-24, both sides** ([before/after](changes-2026-12-24-item-10/README.md)) | L |
| 11 | Receivable, W + R | On Rony's list | R lists **POS sales only**, so invoices from orders are missing. W has a link but no page (404) | M |
| 12 | Reports, W + R | Rony did not know if they work | R Purchase and Payable read real data. **R Sales, Receivable and Profit & Loss show made-up rows** (Noor Store, Rahman Traders...). W has none of the five. **Sales Report built 2026-12-24 for both** (changes-2026-12-24-item-12-sales). **Purchase Report built 2026-12-25 for both** (changes-2026-12-25-item-12-purchase). **Payable Report built 2026-12-27 for both** (changes-2026-12-27-item-12-payable). **Receivable Report built 2026-12-27 for both** (changes-2026-12-27-item-12-receivable). **Profit & Loss Report built 2026-12-27 for both** (changes-2026-12-27-item-12-profit-loss). All five done | L |

### What reaches finance today (item 10)

| Event | Reaches Transactions? |
|-------|------------------------|
| Daybook entries: expense, bill, income, loan, advance, Close Day difference | Yes |
| POS sale, W + R | Yes |
| Buying: goods received, supplier paid, received purchase returned | Yes |
| Wholesaler sells to a retailer (invoice) | Yes, since 2026-12-24, when delivered |
| Retailer sells to a consumer (invoice) | Yes, since 2026-12-24, when delivered |
| Customer pays the seller (Pay on the customer page) | Yes, since 2026-12-24 (in the Ledger). **Still missing:** the buying retailer's own books when the wholesaler records it |
| Wholesaler due collection | Yes, since 2026-12-24 |
| Sales return, refund or adjustment | W: yes, since 2026-12-24. R: cancelled invoices need nothing; a consumer return after delivery: yes, since 2026-12-27, when the admin approves it (changes-2026-12-27-consumer-returns) |

Build it in this order, each step tested with a real order before the next:
1. Wholesaler invoice delivered: sale and customer due.
2. Retailer invoice delivered: the same.
3. Customer payment and due collection: money into Cash, Bank or Online, and the due goes down. Both sides.
4. Returns and cancelled invoices reverse the above.
5. Older orders: decide whether to add them (see questions). This changes live data.

**Watch out:** Profit & Loss and Balance Sheet already add up sales straight from orders. Once sales also post to finance, they would count twice unless both reports change in the same step (`profit-loss.ts:230-322`, `balance-sheet.ts:447-625`). W POS hit this before.

### My Orders (item 8)

Built 24 December. See
[changes-2026-12-24-item-8](changes-2026-12-24-item-8/README.md).

### Detail pages to check (item 9)

- [x] R: Purchase Orders, Purchase Return, Purchase Estimate, Order List, Delivery, Sales, Sales Return
- [x] W: Purchase Orders, Purchase Return, Purchase Estimate, Order List, Invoicing, Sales, Sales Return, Sales Estimate

Done 24 December: 12 mistakes fixed, 5 questions for Rony. See
[changes-2026-12-24-item-9](changes-2026-12-24-item-9/README.md).

On each: top filters, footer, then open one row and compare ID, date, customer, items, quantity, amount, paid, due and status with the real order.

Also marked yellow, but outside the pages Rony named: products, stock, contacts, offers and My Store (both), Delivery Management (W), Reward Wallet (R).
In the R doc, Low Stock is marked under Inventory but has no link in the R sidebar.

## C. Financial Overview (new page)

| # | Page | What the client asked | What the code does now | Size |
|---|------|------------------------|------------------------|------|
| 13 | Finance → Financial Overview, W + R | The page described below | **Built 2026-12-24**, see [changes-2026-12-24-item-13](changes-2026-12-24-item-13/README.md). Was: R four link cards, W "Coming Soon" | M |

- Period: Today, This Month, This Year, or a chosen month.
- **Total Income** with the number of invoices behind it.
- **Total Expense** with the number of bills behind it.
- **Net Balance** (profit) with the profit percentage.
- **Cash Flow Trend**: three separate filled lines (Income, Expense, Profit), each its own colour. Pointing at a date shows a vertical line and all three amounts. The title text sits inside the chart box.
- The chart library (recharts) is already in the project.

Do this **after item 10**. Before that, income would show only POS and manual entries, and the page would look wrong.

## Suggested order

1. Items 1–6: one batch, one before/after document.
2. Item 9, so any wrong information is found before finance starts using it.
3. Item 8.
4. Item 10, step by step.
5. Items 11 and 12, then 13. They all depend on 10.
6. Item 7, once those pages have their final columns.

## Already done, no change needed
- "Another order is pending" block for consumers: removed (2c0ad756, a3ee8063).
- Ordering more than the stock: allowed (71ee8b08).
- Close Day difference goes to its own account and shows in Transactions.

## Needed from Rony
1. ~~The Consumer file.~~ Received 2026-12-24. It has the finance designs, including all five Reports (item 12), and My Orders: item 8 still has to be compared with it.
2. ~~The finance corrections.~~ `Finance.pdf`, compared 2026-12-24: [finance-pdf-check-2026-12-24.md](finance-pdf-check-2026-12-24.md).

## Open questions
- Item 4: Income and Expenses are not on Rony's list. Remove only the links and keep the working Expenses pages? (Suggested: yes.)
- Item 6: is Accounts the same page as today's Categories? Rony said "that list is the accounts". (Suggested: yes.)
- Item 8: does "no payment information" mean removing the Payment box completely, or keeping one line such as "Cash on delivery"? (Suggested: one line.)
- Item 10: when does a sale count as income: when invoiced or when delivered? (Answered: delivered. Built.)
- Item 10, retailer: does Order Complete mean the cash was received? (Answered by Shorno 2026-12-24: no. It stays due until the shop records it with Pay on the customer's page. POS is always paid in full. Built.)
- Item 11 (built, see changes-2026-12-24-item-11): how many days after delivery does a due count as Overdue? His dashboard design shows an Overdue amount without a rule.
- Item 10: add older orders to finance, or start from the day it goes live? (New suggestion: add them once with `book-order-sales.ts`. Starting from that day would make Customer Receivable too low when an old due is paid.)
- Item 12, Profit & Loss: does Gross Profit count delivery and other income, and returns? His report drawing and `Finincial impact.pdf` differ, so the report and the Finance page show different Gross Profits (same Net Profit).

## Two more files from Rony (2026-12-27)

**report.pdf** (1 page): the columns of the reports.
- Sales and Purchase: Invoice No, Date, Customer, Amount, Discount, Net on a computer. No Date on a phone.
- Payable and Receivable: Bill No., Supplier, Due Date, Total Bill, Due, Status on a computer. No Total Bill on a phone. Example: INV-261221-2-00010, Algoverse, 13 Days, ৳1,500, ৳0, Paid.
- Profit & Loss: Date Range box with refresh, Choose Year, Start Date, End Date; Export at the top.

**Finincial impact.pdf** (8 pages): one worked example, from buying 4 LPG cylinders to selling them.
- A purchase is not an expense. It is stock (Inventory Asset) at its landed cost: 8,260 - 826 discount + 371.70 tax + 80 delivery = 7,885.70. It becomes a cost (Cost of Goods Sold) only when it is sold.
- Sale: 8,369.20 after discount - 7,885.70 cost = 483.50 gross profit; + 120 delivery income = 603.50 net profit.
- **Built 27 December** in Profit & Loss, Balance Sheet and Financial Overview (Shorno: follow Rony's rules). It replaces step 4 of 25 December. See [changes-2026-12-27-cost-when-sold](changes-2026-12-27-cost-when-sold/README.md).

Questions for Rony:
- Due Date "13 Days": days left to pay, or days of credit given? And what makes a bill Overdue? Built as days left, Overdue once the date has passed.
- Where does a seller set the credit days? No screen for it exists, so no bill has a due date yet.
- ~~Do the empty cylinders that come back from an exchange sale count as stock, at their Empty Pack Price?~~ Yes (Shorno, 27 December). Built.
- ~~Page 5 of the example: net profit 483.50 or 603.50?~~ Both are right: page 5 also has a 120 delivery cost paid by the shop.
