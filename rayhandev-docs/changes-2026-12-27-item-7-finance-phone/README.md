# Item 7: finance pages on a phone (2026-12-27)

Rony asked for fewer columns and simpler filters. All eight finance pages were checked for the retailer and the wholesaler on a small phone (360 px). The changed pages were checked again on a normal phone (390 px): all of them for the retailer, and Transactions, Receivable, Ledger and Balance Sheet for the wholesaler. Nothing scrolls sideways and no list value is cut off.

| Page | Before | Now |
|---|---|---|
| Financial Overview | The title ran under the date box on a small phone | Both fit |
| Transactions | Names and accounts ended in "…" | Shown whole |
| Receivable, Payable | Long names were cut | Shown whole |
| Ledger | Long descriptions, cut off, in tiny text | The document's number, as Rony drew it. Opening the row shows the full text |
| Profit & Loss, Balance Sheet | The filters filled half the screen, with two calendar icons in each date box | Date Range and Update Report in one line, the year and dates in the next |
| Accounts | - | Already right, not changed |

## Also fixed
- **Export** on Profit & Loss and Balance Sheet did nothing. It now saves the page for Excel.
- "Compare to a prior period" on the Balance Sheet did nothing and is not in Rony's drawing. It is removed.
- The window of a Ledger entry was a little too wide on a phone.

On a computer the pages look the same, with one calendar icon instead of two. In Transactions a long number now takes two lines instead of being cut.

## Found, not changed
- **Balance Sheet of an older date** (fixed the same day, see changes-2026-12-27-balance-sheet-older-dates): cash, bank and the other accounts always show today's balance, whatever date is chosen (`packages/api/src/routers/balance-sheet.ts` reads `currentBalance`). Today's Balance Sheet is not affected.
- **Report Type** on the Balance Sheet is not in Rony's drawing. It works, so it stays unless he wants it gone.

## Pictures (real data, small phone)
| Page | Before | After |
|---|---|---|
| Financial Overview | ![](overview-before.png) | ![](overview-after.png) |
| Transactions | ![](transactions-before.png) | ![](transactions-after.png) |
| Receivable | ![](receivable-before.png) | ![](receivable-after.png) |
| Ledger | ![](ledger-before.png) | ![](ledger-after.png) |
| Profit & Loss | ![](profit-loss-before.png) | ![](profit-loss-after.png) |
| Balance Sheet | ![](balance-sheet-before.png) | ![](balance-sheet-after.png) |
