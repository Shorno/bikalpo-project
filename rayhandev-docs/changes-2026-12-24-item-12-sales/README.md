# Item 12, part 1: Sales Report (2026-12-24)

Reports → Sales Report, one shared page for the retailer and the wholesaler. It follows the drawing in Rony's CONSUMER document (Shorno, 2026-12-24: start with the retailer, use that layout for both, change the retailer's separately if needed). Before, the retailer's page showed made-up rows and the wholesaler had none.

## On the page
- **Date Range**, From, To and Customer, applied with **Update Report**. It opens on this year. The ready-made ranges are the ones of the Financial Overview; Rony's drawing has only a year there.
- **Totals**: Total Invoice, Total Sales, Discount, Return, Net Sales.
- **List**: Invoice No, Date, Customer, Amount, Net. Rony drew seven columns, his own rule is five a list, so Discount and Return are in the totals, in the export and in the invoice's window.
- A row opens the invoice, the same window as on the Sales page.
- **Export** downloads all seven columns with a total line, for Excel.

## What is counted
- Delivered order invoices and completed POS sales, by the day they were handed over. Not cancelled or undelivered ones.
- Amount is before the discount, with delivery and other charges. Net = Amount − Discount − Return.
- Return is what was settled on that invoice. A return made on a whole order comes off its oldest invoice first.
- Net Sales is the same as Total Income in the Financial Overview for the same dates (tested), with two exceptions: sales typed into the Daybook have no invoice and are not listed, and a return settled in another period shows here on its invoice.

## Also changed
- The Sales invoice window now shows a refunded return as "Returned". Before, it only showed returns taken off the due.

## Pictures (real test data)
| Retailer | Wholesaler | Phone |
|---|---|---|
| ![](1-retailer.png) | ![](2-wholesaler.png) | ![](3-phone.png) |
