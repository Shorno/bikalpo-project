# Finance.pdf compared with what we built (24 December 2026)

Rony's `Finance.pdf` (six pages, Bangla) against our finance, with real test data. A1–A5 are fixed: [changes-2026-12-24-finance-fixes](changes-2026-12-24-finance-fixes/README.md). B1, B2 and B5 are done: [changes-2026-12-24-accounts](changes-2026-12-24-accounts/README.md). B3 and B4 are done: [changes-2026-12-24-step-3](changes-2026-12-24-step-3/README.md). Question 1 is decided and built: [changes-2026-12-25-step-4](changes-2026-12-25-step-4/README.md). C and question 3 are open.
**W** = wholesaler, **R** = retailer.

## Right already
- A delivered sale, a POS sale, a customer payment and a wholesaler's due collection reach Transactions, the Ledger and Customer Receivable by themselves (parts 2, 3, 9).
- Both test shops' books balance: what they own equals what they owe plus their own money.
- Close Day: difference = counted cash − account balance, and it reaches the Ledger and Profit & Loss (part 8).
- Income in the Financial Overview, Profit & Loss and the Sales Report is the same amount.

## A. Wrong numbers (all fixed 24 December)

| # | What is wrong | Proof | Where |
|---|---------------|-------|-------|
| A1 | When the wholesaler completes a delivery, the retailer gets the stock but the purchase is not booked. Payments for it are, so Supplier Payable is too low. The return of such goods is not booked either | 12 of 13 delivered invoices missing at Mirpur Bazar: ৳1,52,849.37 of goods, ৳5,929 of returns | `invoice-fulfillment.ts:171` (`recognizePlatformPurchaseReceipt` runs only when the buyer confirms) |
| A2 | The Ledger shows today's balance for any past dates | November (no entries) opens and closes with ৳3,99,77,085 cash | `finance.ts`, `getGeneralLedger`: closing = current balance |
| A3 | Pay on the Finance → Payable page lowers the supplier's due, but not Cash or Supplier Payable. Pay on the supplier's page does it right | Read in the code | `supplier-payment.ts:16` |
| A4 | Accounts → Edit can set any balance by hand, with nothing on the other side. The PDF: the balance can never be edited | Read in the code | `finance.ts`, `updateAccount` |
| A5 | Editing or deleting a Ledger row changes one side of the entry only | Read in the code | `finance.ts`, `updateLedgerTransaction`, `deleteLedgerTransaction` |

## B. Rules in the PDF we do not follow yet

| # | PDF | Now |
|---|-----|-----|
| B1 (list done; choosing the exact bank or MFS on payments is open) | Bank Account and Mobile Banking (MFS) are parents. Money goes to one bank or MFS under them; the parent shows the total | Flat list. Bank Account and Online Banking hold money themselves. R POS cannot choose which bank |
| B2 (done) | Its own list of 110 accounts, 62 of them banks | 98 accounts, 4 banks. 59 banks and 20 others are missing by name; about 65 of ours are not on his list |
| B3 (done) | Sales Discount (a minus) and Other Income (Delivery) are separate accounts | A sale is booked as one amount: discount already off, delivery inside |
| B4 (done) | Close Day: extra cash is Other Income, short cash is Other Expense, by the running total | Both go to "Discrepancy", an expense. Profit is right, but extra cash shows as a minus expense. New name: Cash Over & Short |
| B5 (done) | Edit account: with a balance only the name, and only for Asset, Liability, Equity. At zero everything | Default accounts cannot be renamed; own accounts can be changed fully |

## C. Screens

| # | Page | PDF | Now |
|---|------|-----|-----|
| C1 (done) | Transactions | ID, Title/Name, Date, Payment Account, Amount, Action; phone without Date. Totals line: Transaction, Amount | Date, Type, Description, Account, Amount; cards on a phone; no totals line |
| C2 (done) | Payable, Receivable | ID, Name, Date, Amount, Action | Payable: Supplier, Credit Limit, Outstanding, Actions. Receivable: Customer, Invoices, Due Amount, Last Payment, Action |
| C3 (done) | Accounts | Name, Type, Category, View. View opens the history (Date, Type, Description, Amount) with an Edit button | Extra checkbox column; Edit in the menu |
| C4 (done) | General Ledger | Date, Type, Description, Amount, with Opening and Closing Balance rows; same on a phone | Extra Balance column; 900px wide on a phone |

## Questions for Rony
1. **When do goods bought become a cost?** His PDF does not say, and his CONSUMER document says both: on the day they are bought (purchase cases, Profit & Loss drawing) and on the day they are sold (sales step 15: sold 1,034, cost 700, profit 334). Doing both counts it twice. Today the Overview uses the day of buying and Profit & Loss has no cost at all, so W shows −৳15.35 crore on one page and +৳2.08 lakh on the other.
   Suggested: the day of selling. Unsold stock stays Product Inventory, an asset on his own list. **Decided 25 December (Shorno): the day of buying, for now. Changed 27 December to the day of selling, from Rony's Finincial impact.pdf.**
2. **Accounts of ours that are not on his list** (Shop Rent, Fuel, Facebook Ads...): remove, or keep and add his? **Decided 24 December (Shorno): use his list, keep any account that already has entries.**
3. **Transactions on a phone:** the column list has no Date, the note beside it says Date stays. Suggested: no Date column, the date under the name. **Built without the date 25 December, because our phone lists show one value per column; Rony can still choose.**

## Order
1. ~~A1–A5, with a one-time correction of orders already delivered.~~ Done.
2. ~~B1, B2, B5.~~ Done.
3. ~~B3, B4.~~ Done.
4. ~~Cost of goods and Profit & Loss.~~ Done.
5. ~~C1–C4 (this includes item 7, finance on a phone).~~ Done, see [changes-2026-12-25-step-5](changes-2026-12-25-step-5/README.md).
6. Back to item 12: Purchase, Payable and Receivable reports.

Found while fixing: the wholesaler's **Quick Purchase** and **Record supplier bill** raise the supplier's due but write nothing in the Ledger, and Quick Purchase adds no stock. Paying such a due takes the money from Cash correctly, but Supplier Payable then goes below zero by that amount.
