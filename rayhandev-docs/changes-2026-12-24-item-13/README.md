# Item 13: Financial Overview (2026-12-24)

Finance → Financial Overview, one shared page for the retailer and the wholesaler. It follows the drawing in Rony's CONSUMER document and what he said in the meeting. Before, the retailer had four link cards and the wholesaler "Coming Soon".

## On the page
- **Dates**: Today (first), Last 7 Days, Last 30 Days, This Month, Last Month, Last 6 Months, Last 1 Year, This Year, or Custom with a start and an end date. The dates covered show under the title. Last 6 Months and Last 1 Year are whole months, this one included.
- **Total Income**, with the number of invoices.
- **Total Expenses**, with the number of bills, and stock purchases and other expenses shown apart.
- **Net Balance**, income minus expenses, with the percentage of income. Blue for a profit, red for a loss.
- **On a phone** the three boxes are left out. The header of the graph shows only Income, Expense and Balance with their exact amounts (Rony in the meeting, Shorno 2026-12-24).
- **Cash Flow Trend**: Income, Expense and Profit (Balance on a phone) as three filled lines. Pointing at a date shows a vertical line and all three amounts. Day by day up to 62 days, by month beyond that. A single day shows its year, January to December, as Rony drew it.

## What is counted
- **Income**: delivered invoices less returns, POS sales, and money in and sales typed into the Daybook. Always equal to Profit & Loss (tested).
- **Stock purchases**: wholesaler invoices the day they are delivered, less returns, and purchases received from suppliers added by hand. A retailer's purchase is the same invoice, amount and day as the wholesaler's sale.
- **Other expenses**: Finance → Expenses and the Daybook. Equal to Operating Expenses in Profit & Loss (tested).

## Good to know
- Net Balance is not the profit on the goods sold: stock counts in full the day it arrives, even if it is sold later.
- For the same reason it differs from Finance → Profit & Loss, which does not subtract stock purchases yet. Rony's design does subtract them. To settle with the Profit & Loss report in item 12.

## Pictures (real test data)
| Retailer, Last 7 Days | Wholesaler, Last 30 Days | Phone, Today | Phone, Custom |
|---|---|---|---|
| ![](1-retailer-last-7-days.png) | ![](2-wholesaler-last-30-days.png) | ![](4-phone-today.png) | ![](3-phone-custom.png) |

Both test shops bought very large opening stock on 24 December (about ৳59 lakh and ৳15 crore), so they show a loss.

## Checks
Type check clean. Services 202 pass, 2 older failures unrelated to this. Routers 249 pass. Both database tests pass.
