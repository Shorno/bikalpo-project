# Item 12, part 5: Profit & Loss Report (2026-12-27)

Reports → Profit & Loss Report: month by month, one shared page for the retailer and the wholesaler. The top is Rony's `report.pdf` and the lines are those of his CONSUMER document. Before, the retailer's page showed only zeros that were typed into the page, and the wholesaler had none. All five reports are now built.

## On the page
- **Date Range** with a refresh button, **Choose Year**, **Start Date**, **End Date**. A change shows at once.
- **Export** (the arrow at the top) saves the same table for Excel.
- One column per month, up to this month. Where not all of them fit, it opens on the newest; swipe for the older ones.

## The lines
| Line | What it is |
|---|---|
| Sales | Goods sold, less the discount |
| Others | Delivery charges, services and other income |
| Purchase, Cost of Goods Sold | What the sold goods cost, the same number in both places, as in his drawing |
| Gross Profit | Total Sales less Total Purchase |
| Sales Return | What was given back for returned goods |
| Other Expenses | Expenses and cash short |
| Net Profit | Total Sales less Total Expense |

The cost is in Total Expense once, so it is not taken off twice.

## Checked
- Each month's sales, other income, cost, expenses and net profit equal Finance → Profit & Loss for the same month, for every shop (test: `PROFIT_LOSS_REPORT_DB_TEST=1`).
- December: Mirpur Bazar Store ৳266.60, Algoverse Wholesale ৳44,634.82.

## To ask Rony
**Gross Profit** is not the same on the two pages, because his papers draw it in two ways. Net Profit is the same.

| December | This report | Finance → Profit & Loss |
|---|---|---|
| Algoverse Wholesale | ৳50,563.82 | ৳42,014.82 |
| Mirpur Bazar Store | ৳12,266.60 | ৳11,136.60 |

This report's drawing counts Others in it and takes returns off later. `Finincial impact.pdf` counts only the goods.

## Pictures (real data)
| Retailer | Wholesaler | Phone |
|---|---|---|
| ![](1-retailer.png) | ![](2-wholesaler.png) | ![](3-phone.png) |
