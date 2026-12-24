# Finance: five wrong numbers fixed (24 December 2026)

From [finance-pdf-check-2026-12-24.md](../finance-pdf-check-2026-12-24.md), part A. No database change. Real test data in the pictures.

## 1. A delivery is now in both books
When a wholesaler's invoice is delivered, the buyer's stock and Supplier Payable go up in the same moment as the wholesaler's sale. A settled return, and a payment the wholesaler or the rider records, also reach the buyer's books. Confirming the receipt later books nothing twice.

| Mirpur Bazar Store | Before | After |
|---|---|---|
| Product Inventory | 5,942,058.00 | 6,088,978.37 (same as Purchases in the Financial Overview) |
| Supplier Payable | 5,753,338.00 | 5,890,258.37 |
| Cash on Hand | 829,608.00 | 819,608.00 (two payments of 5,000 the wholesaler had recorded) |

What the two buyers owe Algoverse (89,638.37 + 23,690.00) is now exactly its Customer Receivable, 113,328.37.

![Balance Sheet, retailer](balance-sheet-retailer.png)

## 2. The Ledger shows the balance of the chosen dates
November had no entries but opened and closed with today's cash. Now it shows nothing for November, and a past period opens and closes with what was there on those days.

![Ledger](ledger.png)

## 3. Pay on the Payable page takes the money out
The amount leaves Cash, Bank or Online Banking, Supplier Payable goes down, and the oldest bills are paid first with a bill number. Not enough money in the account, or more than the due, is refused. The history lists every payment, also those made on the supplier's page.
৳5,000 was really paid here: cash went from 819,608 to 814,608.

![Payable after paying](payable-paid.png)

## 4. A balance can't be typed over
Accounts → Edit shows the balance, read-only. The amount on a new account is still its opening balance.

![Edit account](account-balance-locked.png)

## 5. Editing or deleting an entry changes both sides
Changing Owner Capital from 1,000,000 to 1,000,500 moved Cash by 500 too (then put back). An entry with several lines is changed on the line; its total follows. Entries whose second account is not written on the row (loan, advance, fixed asset, product purchase or sale) are now read-only: correct them with Money In or Money Out.

## Release
1. API first, then web.
2. Once: `cd packages/api && bun --env-file=../../apps/server/.env src/scripts/book-order-sales.ts`. It books old deliveries, payments and returns for buyers too, and is safe to run again.
   A buyer who never entered its opening cash can show a minus there afterwards (Abdur Rahman, -1,000 in the test data).

## Checked
- Types: no errors. Router tests 249 of 249. Service tests 208 pass; 2 older failures (POS percentage discount, open-order deadlines) and 1 that times out in the full run and passes alone.
- Database tests: retailer order flow, and both sides of a sale, payment and return.
- Ledger, Payable, Accounts, Balance Sheet and Transactions opened for both sides.
