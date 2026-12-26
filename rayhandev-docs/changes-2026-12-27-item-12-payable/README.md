# Item 12, part 3: Accounts Payable Report (2026-12-27)

Reports → Accounts Payable Report, one shared page for the retailer and the wholesaler, on Rony's `report.pdf` (columns) and his CONSUMER document (totals and windows). Before, the retailer had an older page in another layout and the wholesaler had none.

## On the page
- **Date Range**, From, To and Supplier, applied with **Update Report**, as on the other reports.
- **Totals**: Total Bills, Outstanding, Paid, Overdue.
- **List, computer**: Bill No., Supplier, Due Date, Total Bill, Due, Status.
- **List, phone**: Bill No., Supplier, Due Date, Due, Status. The status is an icon there: tick = Paid, clock = Unpaid, red triangle = Overdue.
- A row opens the bill. If something is due, **Payment** opens the existing pay window with that bill filled in.
- **Export** has the seven columns of his document, for Excel.

## What is counted
- Invoices from wholesalers once delivered, and bills of suppliers added by hand once received, by the day the goods arrived.
- Total Bill is less what was sent back.
- Outstanding over all dates equals Finance → Payable (tested for every shop).
- Due Date is the number of days left to pay. After the date it reads "3 Days ago" and the bill is Overdue. A bill without a due date shows "—" and is never Overdue.

## Also changed: Sales and Purchase Reports
Columns now as in `report.pdf`. Computer: number, Date, customer or supplier, Amount, Discount, Net. Phone: the same without Date.

## Open
- **No bill has a due date yet.** It comes from the credit days a seller gives, and there is no screen to set them. Until then every Due Date is "—" and Overdue is ৳0.
- Write Off is in his drawing without a rule, so it was left out.
- Questions for Rony are at the end of [client-review-2026-12-23.md](../client-review-2026-12-23.md).

## Pictures (real data)
| Retailer | Wholesaler | Phone |
|---|---|---|
| ![](1-retailer.png) | ![](2-wholesaler.png) | ![](3-phone.png) |

| Bill | Payment, phone | Sales Report | Sales Report, phone |
|---|---|---|---|
| ![](4-bill.png) | ![](5-payment-phone.png) | ![](6-sales-report.png) | ![](7-sales-report-phone.png) |
