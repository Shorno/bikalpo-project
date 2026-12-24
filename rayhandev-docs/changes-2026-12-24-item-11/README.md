# Item 11: Receivable

Finance > Receivable now lists the customers who owe money, the most first, for
the retailer and the wholesaler alike.

| | Before | Now |
|---|---|---|
| Retailer | POS sales only, which are always paid in full | Every customer with a due on a delivered invoice |
| Wholesaler | Page not found | The same page |

Rony's documents have no design under Receivable. The columns follow the small
"Customer Due" table on the wholesaler's dashboard design.

| On the page | Meaning |
|---|---|
| Customers owe you | What is due on delivered invoices |
| On invoices not delivered yet | Billed, but not owed in Finance until delivery |
| Paid ahead, or owed back for returns | Money customers paid that you still owe them |
| Due sales entered in the Daybook | Typed in the Daybook, so no customer page. Shown only when there are some |
| Click a customer | Opens their unpaid bills, the oldest first: bill, returned, paid and still due |
| Click a bill | Opens the invoice |
| View | Opens the customer's page, where the due is paid with Pay |

Receivable, plus Daybook dues, less what is owed back, is the Balance Sheet's
Accounts Receivable. The Daybook's **Collect** button now opens this page for
the wholesaler too.

## Tested with LPG orders

| | Receivable | Owed back | Balance Sheet |
|---|---|---|---|
| Wholesaler | 117,532.37 | 4,204 | 113,328.37 |
| Retailer | 6,785 | 0 | 6,785 |
| Retailer, after a payment of 1,665 on the customer's page | 5,120 | 0 | 5,120 |

| | |
|---|---|
| Wholesaler | ![Wholesaler](1-wholesaler.png) |
| Phone | ![Phone](2-wholesaler-phone.png) |
| Retailer | ![Retailer](3-retailer.png) |
| Unpaid bills | ![Unpaid bills](5-unpaid-bills.png) |
| Unpaid bills, phone | ![Unpaid bills, phone](6-unpaid-bills-phone.png) |
| A bill opened | ![A bill opened](7-bill-opened.png) |
| Pay, on the customer's page | ![Pay](4-pay-on-customer-page.png) |

# To know

- **Customer page:** its Due counts an invoice as soon as it is issued, so it is
  higher than Receivable while an invoice is not delivered.
- **Overdue:** Rony's design has an Overdue amount. It needs a rule (how many
  days after delivery), so it is not built.
