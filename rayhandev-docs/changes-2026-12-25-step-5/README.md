# Step 5: the finance pages follow Rony's layout (2026-12-25)

Transactions, Payable, Receivable, Accounts and General Ledger now have the columns drawn in his Finance.pdf, on a desktop and on a phone. The retailer and the wholesaler use the same pages.

| Page | Columns |
|---|---|
| Transactions | ID, Title/Name, Date, Payment Account, Amount, Action. A phone has five, without Date |
| Accounts Payable | ID, Supplier Name, Date, Amount, Action (Pay) |
| Accounts Receivable | ID, Customer Name, Date, Amount, Action (View) |
| Accounts | Name, Type, Category, Action (View) |
| General Ledger | Date, Transaction Type, Description, Amount |

## On a phone

The lists follow the pattern of Sales, Returns and Purchase Orders:

- One value per column, nothing small underneath it.
- An icon at the end of the row instead of the words View and Pay.
- Short IDs (without INV-), whole taka, and dates like 24 Dec 26.
- Transactions has no Date column, as in Rony's phone columns. The eye opens the details, with the date.
- Accounts has no balance under the name. The eye opens the account with its balance.
- Receivable: tapping a row opens the unpaid bills, the eye opens the customer.

## Transactions

- The box under the filters shows how many transactions are listed and what they add up to. Expenses are taken off.
- **+** opens the Daybook, where entries are made. **Export** saves the list for Excel.
- A sale that has not been paid shows "Customer Receivable" as its payment account.
- A sale is one row now, with delivery added and the discount taken off. Before, the discount was missing and delivery was a second row. Extra cash found at Close Day is also listed.
- Because of that, the total changed from ৳36,705.00 to **৳37,523.25** at Mirpur Bazar Store. It now equals the Profit & Loss: income ৳49,523.25 less ৳12,000.00 rent, before bought stock.

| Transactions before | After |
|---|---|
| ![before](transactions-before.png) | ![after](transactions-after.png) |

| Phone before | After |
|---|---|
| ![before](transactions-phone-before.png) | ![after](transactions-phone-after.png) |

## Accounts Payable

- Date is the day of the oldest unpaid bill. The name opens the supplier's page with all bills and payments.
- The Note box in the Pay window is gone: what was typed there was never saved.

| Payable before | After |
|---|---|
| ![before](payable-before.png) | ![after](payable-after.png) |

| Phone before | After |
|---|---|
| ![before](payable-phone-before.png) | ![after](payable-phone-after.png) |

## Accounts Receivable

Date is the day of the oldest unpaid invoice. Opening a row still shows every unpaid invoice.

| Receivable (wholesaler) before | After |
|---|---|
| ![before](receivable-before.png) | ![after](receivable-after.png) |

| Phone before | After |
|---|---|
| ![before](receivable-phone-before.png) | ![after](receivable-phone-after.png) |

## Accounts

| Accounts before | After |
|---|---|
| ![before](accounts-before.png) | ![after](accounts-after.png) |

| Phone before | After |
|---|---|
| ![before](accounts-phone-before.png) | ![after](accounts-phone-after.png) |

**View** opens the account's history, with **Edit** where Rony marked it in red:

| Desktop | Phone |
|---|---|
| ![history](history-after.png) | ![history](history-phone-after.png) |

His edit rules are unchanged. When an account can't be edited, pressing Edit says why.

## General Ledger

- Opening Balance is the first row and Closing Balance the last. Each row shows only its own amount.
- Each type (Asset, Liability...) has one heading with its total.
- Export works now; the button did nothing before. One click opens a row, not a double-click.

| General Ledger before | After |
|---|---|
| ![before](ledger-before.png) | ![after](ledger-after.png) |

| Phone before | After |
|---|---|
| ![before](ledger-phone-before.png) | ![after](ledger-phone-after.png) |

## Tested

Both shops, on a desktop and on 390 and 360 px phones: no page scrolls sideways. Long names and account names are shortened after two lines on a phone. A test payment of ৳10 to Meghna Group (Mirpur Bazar Store, kept) came off Cash on Hand, Supplier Payable and the Payable page. Edit was tried on an account with a balance, one at zero and one that can't be edited.

## Found, not changed

1. (Fixed the same day, see [changes-2026-12-25-payable](../changes-2026-12-25-payable/README.md).) **Payable leaves out what a shop owes wholesalers.** It lists only suppliers added by hand. Mirpur Bazar Store owes Algoverse Wholesale ৳93,842.37: Algoverse sees it under Receivable, Mirpur does not see it under Payable.
2. **Transactions does not list bought stock**, so its Expense total is lower than on the Financial Overview, which counts it.
3. **An expense from the Expenses page** takes the money from Cash in the Ledger but does not appear under its own account, such as Rent.

## For Rony

- Which date does he want in the Date column of Payable and Receivable? We show the oldest unpaid bill.
- Online consumers have no ID in the system, so the retailer's Receivable shows "—" there. What should it be?
