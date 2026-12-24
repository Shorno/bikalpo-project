# Accounts as in Rony's Finance.pdf (24 December 2026)

B1, B2 and B5 of [the PDF check](../finance-pdf-check-2026-12-24.md), for the retailer and the wholesaler.

## What changed
- **His list of 110 accounts** (62 banks, 4 mobile banking) replaces ours. An account of ours that is not on his list is hidden, unless the business already has entries in it. No entry was deleted.
- **Bank Account and Mobile Banking (MFS) are totals.** The banks and mobile accounts are under them, and each has its own balance and history.
- **Payment screens are as before** (Shorno, 24 December): Payment Method is Cash or Bank, Payment Account a plain list. Bank Account comes first and is picked by default; the banks on his list are below it. A new way of choosing the account was tried and taken out, because it was not in his documents.
- **Editing an account:** with a balance only the name can change, and only for Asset, Liability and Equity. At 0, name, type, category and parent can change. The balance never can. A new name shows in the older entries too.
- **New sales are booked under Product Sales** (his name). Older sales stay under Retail Sales or Wholesale Sales. A return comes off the account the sale was booked in.
- **Names:** Online Banking is now Mobile Banking (MFS), Discrepancy is Cash Over & Short, and the Expense window lists his expense accounts.

## Good to know
- Money paid by Bank goes to Bank Account unless one of its banks is chosen. Retailer POS always uses Bank Account and Mobile Banking (MFS). His PDF (part 6) wants each payment on the exact bank or mobile account, so this part is open.
- Accounts the app records on by itself (such as Product Sales and Product Inventory) keep their type, even at 0. Bank Account, Mobile Banking (MFS) and Cash on Hand can only be renamed.
- The Expense window leaves out Depreciation and Cash Over & Short: no money is paid for them.

## Pictures (real test data)
| Before | After |
|---|---|
| ![](1-accounts-before.png) | ![](2-accounts-after.png) |

| Phone | Edit with a balance | History of Bank Account, with its bank |
|---|---|---|
| ![](3-accounts-phone.png) | ![](4-edit-with-balance.png) | ![](5-bank-account-history.png) |

## Tried with real entries
- Retailer: an LPG sale paid by Bank (৳3,635) went to Bank Account. Al-Arafah Islami Bank holds ৳700 and is counted in the total of Bank Account.
- Both balance sheets balance.

## On release
API before web. The new list loads itself the first time a business opens a finance page. No database migration.
