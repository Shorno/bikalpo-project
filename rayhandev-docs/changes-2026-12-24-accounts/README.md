# Accounts as in Rony's Finance.pdf (24 December 2026)

B1, B2 and B5 of [the PDF check](../finance-pdf-check-2026-12-24.md), for the retailer and the wholesaler.

## What changed
- **His list of 110 accounts** (62 banks, 4 mobile banking) replaces ours. An account of ours that is not on his list is hidden, unless the business already has entries in it. No entry was deleted.
- **Bank Account and Mobile Banking (MFS) are totals.** The banks and mobile accounts are under them, and each has its own balance and history.
- **You choose the exact bank or mobile account** when money moves: POS (both sides), a customer's payment, paying a supplier, the Payable page, a stock purchase and all Daybook windows. Accounts in use come first, the rest can be searched. If only one bank is in use, it is already picked.
- **Editing an account:** with a balance only the name can change, and only for Asset, Liability and Equity. At 0, name, type, category and parent can change. The balance never can. A new name shows in the older entries too.
- **New sales are booked under Product Sales** (his name). Older sales stay under Retail Sales or Wholesale Sales. A return comes off the account the sale was booked in.
- **Names:** Online Banking is now Mobile Banking (MFS), Discrepancy is Cash Over & Short, and the Expense window lists his expense accounts.

## Good to know
- Bank and online money recorded before today has no bank, so it stays on the total and is marked "no account chosen yet". Move it with Daybook → Money Out: pay from Bank Account, and choose the bank as the account.
- When a retailer's order payment is recorded by the wholesaler, the retailer's side does not know which of their banks it came from. It stays on the total in the same way.
- Accounts the app records on by itself (such as Product Sales and Product Inventory) keep their type, even at 0. Bank Account, Mobile Banking (MFS) and Cash on Hand can only be renamed.
- The Expense window leaves out Depreciation and Cash Over & Short: no money is paid for them.

## Pictures (real test data)
| Before | After |
|---|---|
| ![](1-accounts-before.png) | ![](2-accounts-after.png) |

| Phone | POS: choose the bank |
|---|---|
| ![](3-accounts-phone.png) | ![](4-pos-choose-bank.png) |

| Customer pays by bKash (wholesaler) | Money Out |
|---|---|
| ![](5-customer-pays-bkash.png) | ![](6-money-out.png) |

| Edit with a balance | History of Bank Account, with its bank |
|---|---|
| ![](7-edit-with-balance.png) | ![](8-bank-account-history.png) |

## Tried with real entries
- Retailer: a POS sale into Al-Arafah Islami Bank (৳42), ৳700 moved to it from Bank Account, ৳42 paid from it to Meghna Group. Its balance and history show ৳700.
- Wholesaler: an LPG sale (৳3,565) and ৳100 from Mirpur Bazar Store, both into bKash Merchant.
- Both balance sheets still balance.
- Not tried in the app: the refund account on a cancelled purchase, which uses the same list.

## On release
API before web. The new list loads itself the first time a business opens a finance page. No database migration.
