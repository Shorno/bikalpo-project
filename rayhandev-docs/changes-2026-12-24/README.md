# Changes of 24 December 2026: before and after

Items 1 to 6 from the 23 December meeting with Rony. The full list is in
[client-review-2026-12-23.md](../client-review-2026-12-23.md).

**W** = wholesaler portal, **R** = retailer portal.

| # | Change | Where to look |
|---|--------|---------------|
| 1 | Less empty space around the search and filters on a phone | W + R → every list |
| 2 | Invoicing uses the same filter box as the other lists | W → Invoicing |
| 3 | One footer on every list: "1–30 of 45 orders", "1 / 2", Previous, Next | W + R → every list |
| 4 | Finance menu shows only Rony's eight links | W + R → sidebar |
| 5 | Reports menu shows only links from Rony's list | W + R → sidebar |
| 6 | Accounts opens the real list of accounts | W + R → Finance → Accounts |

## 1. Tighter filters on a phone

The search and dropdowns are 36px high (they were 44px), with less space between them.

| Before | After |
|--------|-------|
| <img src="images/purchases-phone-before.png" width="260"> | <img src="images/purchases-phone-after.png" width="260"> |

## 2. Invoicing filters

Search on its own row, then Date Range and Invoice Status together. The status tabs did not change.

| Before | After |
|--------|-------|
| <img src="images/invoicing-phone-before.png" width="260"> | <img src="images/invoicing-phone-after.png" width="260"> |

## 3. One footer

Previous and Next always show, and are grey when there is nowhere to go. An empty list has no footer.
Returns had no pages before; it now shows 30 rows per page.
Product tables keep their "rows per page" choice on desktop.

| | Before | After |
|---|--------|-------|
| W Order List | <img src="images/orders-foot-phone-before.png" width="260"> | <img src="images/orders-foot-phone-after.png" width="260"> |
| R Purchase Orders | <img src="images/purchases-foot-phone-before.png" width="260"> | <img src="images/purchases-foot-phone-after.png" width="260"> |

## 4 and 5. Finance and Reports menus

Finance: Financial Overview, Transactions, Receivable, Payable, Accounts, Ledger, Profit & Loss, Balance Sheet.
The Expenses page still works, only its link is gone.

W Reports shows only Purchase Report for now, and that page is still "Coming Soon". The other four links come with
their pages (item 12). W Receivable still has no page (item 11).

<img src="images/w-sidebar-after.png" width="220">

## 6. Accounts

It opened a "Coming Soon" page. It now opens the list of accounts, which includes **Discrepancy**, the account Close Day
uses when the counted cash is short or over. The page used to be called Categories.
"Payment Accounts" under W Settings opened the same "Coming Soon" page, so that link is removed.

| Before | After |
|--------|-------|
| <img src="images/accounts-desktop-before.png" width="420"> | <img src="images/accounts-desktop-after.png" width="420"> |
