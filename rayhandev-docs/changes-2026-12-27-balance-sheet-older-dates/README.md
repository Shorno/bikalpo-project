# Balance Sheet for an older date (2026-12-27)

**Before:** whatever date was chosen, cash, bank, customer dues and supplier dues were today's. The page then added a false "Opening Balance Equity" line to make both sides equal.

**Now:** the page shows what the shop had at the end of the chosen day. It takes today's balances and removes everything entered for later days. The page itself looks the same.

## Real figures for 23 and 24 December
| Shop | Day | Line | Before | Now |
|---|---|---|---|---|
| Mirpur Bazar Store | 23 Dec | Cash and Bank | 828,450.25 | 500.00 |
| Mirpur Bazar Store | 23 Dec | Opening Balance Equity | -6,039,184.82 | gone |
| Mirpur Bazar Store | 24 Dec | Customer dues | 9,390.00 | 5,120.00 |
| Mirpur Bazar Store | 24 Dec | Supplier dues | 5,876,525.07 | 5,885,116.37 |
| Algoverse Wholesale | 24 Dec | Cash and Bank | 40,012,461.75 | 39,991,741.75 |
| Algoverse Wholesale | 24 Dec | Customer dues | 104,637.07 | 113,228.37 |

## How it was checked
- Live data (only read) and the local copy: the Balance Sheet of 27 and 31 December and the whole General Ledger are the same as before the change, for all three shops with entries.
- On 30 November, before the first entry, every account is 0.
- A test on the local copy compares the Balance Sheet with the General Ledger on four days for every shop: cash and bank, customer dues and supplier dues are equal, and both sides of the sheet are equal.

## Good to know
- Loan Received and Fixed Asset in the Daybook save only one amount. With several loans in one entry, an older date shares that amount by what each loan has now. There are no such entries yet.
- The General Ledger cuts its days by the server's clock. The live API needs `TZ=Asia/Dhaka` in Coolify, or entries made before 6 in the morning are listed on the day before. The Balance Sheet does not depend on it.

## Code
- `packages/api/src/services/account-entries.ts`: which entries are on which account. The General Ledger and the Balance Sheet both use it.
- `packages/api/src/services/account-moves.ts`: adds them up.

## Pictures (24 December, real data)
| Retailer | Wholesaler |
|---|---|
| ![](retailer-24-december.png) | ![](wholesaler-24-december.png) |
