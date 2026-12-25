# Item 12, part 2: Purchase Report (2026-12-25)

Reports → Purchase Report, one shared page for the retailer and the wholesaler, on the drawing in Rony's CONSUMER document. It is the Sales Report's page with PO No. and Supplier. Before, the retailer had an older page in another layout and the wholesaler's said "Coming Soon".

## On the page
- **Date Range**, From, To and Supplier, applied with **Update Report**. It opens on this year.
- **Totals**: Total Purchase Orders, Total Purchase, Discount, Return, Net Purchase.
- **List**: PO No., Date, Supplier, Amount, Net. Rony drew seven columns, his own rule is five a list, so Discount and Return are in the totals and the export, as on the Sales Report.
- A row opens the purchase order's own page.
- **Export** downloads all seven columns with a total line, for Excel.

## What is counted
- Orders from a wholesaler once they are delivered, and purchases entered by hand once they are received, by the day the goods arrived. Not cancelled or undelivered ones.
- One row per purchase order. An order that came in parts is one row, on the day of its latest delivery in the dates.
- Amount is before the discount, with delivery and other charges. Net = Amount − Discount − Return.
- Net Purchase is the same as Stock purchases in the Financial Overview for the same dates (tested), with two exceptions: purchases typed into the Daybook have no PO and are not listed, and a return settled in another period shows here on its order.

## Also changed
- The phone list of both reports shows every value whole. Before, long names were cut off, and amounts in lakhs ran into each other.
- The old retailer report was taken out. It counted an order only after the shop confirmed the receipt.

## Pictures (real test data)
| Retailer | Wholesaler | Phone |
|---|---|---|
| ![](1-retailer.png) | ![](2-wholesaler.png) | ![](3-phone.png) |
