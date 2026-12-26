# Item 12, part 4: Accounts Receivable Report (2026-12-27)

Reports → Accounts Receivable Report: what customers owe, one shared page for the retailer and the wholesaler, on Rony's `report.pdf` (columns) and his CONSUMER document (totals). Before, the retailer's page showed made-up customers (Noor Store, Rahman Traders...) and the wholesaler had none.

## On the page
- **Date Range**, From, To and Customer, applied with **Update Report**.
- **Totals**: Total Customers, Total Invoices, Outstanding, Received, Overdue.
- **List, computer**: Invoice No., Customer, Due Date, Invoice, Due, Status.
- **List, phone**: the same without the Invoice amount, and the status as an icon: tick = Paid, dashed circle = Partial, clock = Unpaid, red triangle = Overdue.
- A row opens the invoice. If something is due, **Payment** leads to the customer's page, the one place a customer's due is paid.
- **Export** has the seven columns of his document, for Excel.

## What is counted
- Invoices once delivered, by the day the goods were handed over, less what was sent back.
- POS sales are paid in full at the till, so they are not listed. An older one with a due left is.
- Outstanding over all dates equals Finance → Receivable, customer by customer (tested for every shop).
- Due Date is the number of days left to pay, as on the Payable Report. No invoice has one yet, because there is no screen to set credit days: it shows "—" and Overdue is ৳0.

## Also changed
- The old page's code with the made-up rows is deleted (about 1,500 lines). Profit & Loss still shows its old page; it comes next.

## Pictures (real data)
| Retailer | Wholesaler | Phone |
|---|---|---|
| ![](1-retailer.png) | ![](2-wholesaler.png) | ![](3-phone.png) |

| Invoice | Invoice, phone |
|---|---|
| ![](4-invoice.png) | ![](5-invoice-phone.png) |
