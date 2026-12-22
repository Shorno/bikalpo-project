# Daybook windows: before and after (22 December 2026)

All 11 Quick Entry windows on the Daybook, for wholesaler and retailer. The layout is the same as before. The styling, dropdowns, search, wording and saving were fixed.

Open them at http://shop.bikalpo.localhost:3101/dashboard/daybook (retailer) or http://warehouse.bikalpo.localhost:3101/dashboard/daybook (wholesaler).

## What was wrong

The review scored the old windows 14 out of 40.

- **Colours:** seven windows had green buttons and a grey-blue background, four had blue buttons and white. One field had a permanent green border.
- **Dropdowns:** four different kinds. One was dark glass, some were made by hand, one was the browser's own.
- **Search lists:** the account list in Money In and Money Out was cut off, only 9 pixels of it could be seen. Arrow keys and Enter did nothing, and Escape closed the whole window.
- **Phone:** fields ran off the screen in Bill, Customer Advance and Opening Stock. The Expense lines were squeezed until nothing could be read.
- **Made-up data:** sample customers such as "XYZ Customer", and a sample cash balance of 90,000 that showed when no accounts were loaded.
- **Lost work:** in Sale, Loan and Customer Advance the window closed even when saving failed, and the failed entry still counted in the reports in that browser.

## What changed in every window

| Part | Now |
|---|---|
| Components | shadcn only: Field, Input, Select, Popover + Command for search, Calendar, Table, Alert, Dialog |
| Colours | White, with the app's blue for the main button. Amber only for money owed, red only for errors |
| Search | Your real suppliers, customers and accounts, with phone and due amount. A new name can be typed where that was allowed before |
| Keyboard | Arrow keys, Enter and Escape work in every list. Every field has a name for screen readers |
| Phone | Each line becomes a small stacked form with its own labels. Nothing runs off the screen |
| Errors | Shown under the field that is wrong, and the cursor goes there |
| Saving | The window closes only after the entry is really saved. If it fails, everything typed stays |
| Closing | if something was typed or picked, it asks "Discard this entry?" first |
| Numbers | Bangla digits work (১,২০০). Text that is not a number gives an error |

## New checks when saving

- A due sale needs a customer, and a due purchase needs a supplier.
- Customer Advance and Supplier Advance need a name.
- Bill cannot pay more than the account has, the same as the other money-out windows.
- A line with an amount needs an account. Before, Money In/Out and Opening Stock dropped such a line without saying so.

## Dropdowns and errors

**Payment Type list**

| Before | After |
|---|---|
| <img src="images/o-sale-select-before.jpg" alt="Payment Type list" /> | <img src="images/o-sale-select-after.jpg" alt="Payment Type list" /> |

**Supplier search**

| Before | After |
|---|---|
| <img src="images/o-bill-supplier-before.jpg" alt="Supplier search" /> | <img src="images/o-bill-supplier-after.jpg" alt="Supplier search" /> |

**Payee search**

| Before | After |
|---|---|
| <img src="images/o-expense-payee-before.jpg" alt="Payee search" /> | <img src="images/o-expense-payee-after.jpg" alt="Payee search" /> |

New pictures only:

**Account search in Bill**

<img src="images/o-bill-account-after.jpg" alt="Account search in Bill" width="700" />

**Account search in Money In**

<img src="images/o-moneyin-account-after.jpg" alt="Account search in Money In" width="700" />

**Date**

<img src="images/o-sale-date-after.jpg" alt="Date" width="700" />

**Error under the field**

<img src="images/o-sale-error-after.jpg" alt="Error under the field" width="700" />

**Dues beside the form in Money Out**

<img src="images/o-money-party-after.jpg" alt="Dues beside the form in Money Out" width="700" />

**Lines on a phone**

<img src="images/op-bill-lines-after.jpg" alt="Lines on a phone" width="300" />

**Dues on a phone**

<img src="images/op-money-party-after.jpg" alt="Dues on a phone" width="300" />

## Every window

### Product Sale

| Before | After |
|---|---|
| <img src="images/d-sale-before.jpg" alt="Product Sale" /> | <img src="images/d-sale-after.jpg" alt="Product Sale" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-sale-before.jpg" alt="Product Sale on a phone" /> | <img src="images/p-sale-after.jpg" alt="Product Sale on a phone" /> |

### Product Purchase

| Before | After |
|---|---|
| <img src="images/d-purchase-before.jpg" alt="Product Purchase" /> | <img src="images/d-purchase-after.jpg" alt="Product Purchase" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-purchase-before.jpg" alt="Product Purchase on a phone" /> | <img src="images/p-purchase-after.jpg" alt="Product Purchase on a phone" /> |

### Expense

| Before | After |
|---|---|
| <img src="images/d-expense-before.jpg" alt="Expense" /> | <img src="images/d-expense-after.jpg" alt="Expense" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-expense-before.jpg" alt="Expense on a phone" /> | <img src="images/p-expense-after.jpg" alt="Expense on a phone" /> |

### Bill

| Before | After |
|---|---|
| <img src="images/d-bill-before.jpg" alt="Bill" /> | <img src="images/d-bill-after.jpg" alt="Bill" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-bill-before.jpg" alt="Bill on a phone" /> | <img src="images/p-bill-after.jpg" alt="Bill on a phone" /> |

### Fixed Asset Purchase

| Before | After |
|---|---|
| <img src="images/d-fixed-asset-before.jpg" alt="Fixed Asset Purchase" /> | <img src="images/d-fixed-asset-after.jpg" alt="Fixed Asset Purchase" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-fixed-asset-before.jpg" alt="Fixed Asset Purchase on a phone" /> | <img src="images/p-fixed-asset-after.jpg" alt="Fixed Asset Purchase on a phone" /> |

### Loan Received

| Before | After |
|---|---|
| <img src="images/d-loan-before.jpg" alt="Loan Received" /> | <img src="images/d-loan-after.jpg" alt="Loan Received" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-loan-before.jpg" alt="Loan Received on a phone" /> | <img src="images/p-loan-after.jpg" alt="Loan Received on a phone" /> |

### Supplier Advance

| Before | After |
|---|---|
| <img src="images/d-supplier-advance-before.jpg" alt="Supplier Advance" /> | <img src="images/d-supplier-advance-after.jpg" alt="Supplier Advance" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-supplier-advance-before.jpg" alt="Supplier Advance on a phone" /> | <img src="images/p-supplier-advance-after.jpg" alt="Supplier Advance on a phone" /> |

### Customer Advance

| Before | After |
|---|---|
| <img src="images/d-customer-advance-before.jpg" alt="Customer Advance" /> | <img src="images/d-customer-advance-after.jpg" alt="Customer Advance" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-customer-advance-before.jpg" alt="Customer Advance on a phone" /> | <img src="images/p-customer-advance-after.jpg" alt="Customer Advance on a phone" /> |

### Money In

| Before | After |
|---|---|
| <img src="images/d-money-in-before.jpg" alt="Money In" /> | <img src="images/d-money-in-after.jpg" alt="Money In" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-money-in-before.jpg" alt="Money In on a phone" /> | <img src="images/p-money-in-after.jpg" alt="Money In on a phone" /> |

### Money Out

| Before | After |
|---|---|
| <img src="images/d-money-out-before.jpg" alt="Money Out" /> | <img src="images/d-money-out-after.jpg" alt="Money Out" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-money-out-before.jpg" alt="Money Out on a phone" /> | <img src="images/p-money-out-after.jpg" alt="Money Out on a phone" /> |

### Opening Stock

| Before | After |
|---|---|
| <img src="images/d-opening-stock-before.jpg" alt="Opening Stock" /> | <img src="images/d-opening-stock-after.jpg" alt="Opening Stock" /> |

Phone:

| Before | After |
|---|---|
| <img src="images/p-opening-stock-before.jpg" alt="Opening Stock on a phone" /> | <img src="images/p-opening-stock-after.jpg" alt="Opening Stock on a phone" /> |

## Tested

- All 11 windows were tested as retailer, and Sale and Bill as wholesaler: empty form, missing account, keyboard search, Bangla digits and save. Failed saves were tested in Sale, Loan, Customer Advance and Bill.
- The saves were faked, because this computer uses the live database. **No real entry was saved.**

## Still open

- Print, Make recurring and Attachments did nothing before. They are still in place, but now greyed out or marked "Not available yet".
- The Expense payment method (Cheque, Card and so on) is kept only in the browser. The server stores only cash or bank.
- Select lists on other pages of the app are still dark glass.
