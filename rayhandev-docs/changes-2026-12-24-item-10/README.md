# Item 10, wholesaler side: order sales reach Finance (24 December 2026)

From the 23 December meeting: orders and sales must appear in Transactions by
themselves. Plan: [client-review-2026-12-23.md](../client-review-2026-12-23.md).

This part covers what a **wholesaler** sells to retailers and other
wholesalers. Retailer sales to consumers are the next part.

## What is recorded now

| What happens | Transactions | Ledger |
|--------------|--------------|--------|
| Invoice delivered (rider, pickup or Order Complete) | Income (Sale), with the invoice and the customer | Customer Receivable up, Wholesale Sales up |
| Customer pays, recorded by the wholesaler or by the buyer, or cash on delivery when the goods are received | Not listed: the sale was already the income | Cash, Bank or Online up, Customer Receivable down |
| Return settled | Expense (Sale Return) | Wholesale Sales down, Customer Receivable down |
| Order placed, accepted, invoiced, or invoice cancelled before delivery | Nothing | Nothing |

## Tested with LPG orders

Two orders from Mirpur Bazar Store to Algoverse Wholesale, through the app's
own steps. Change in each figure after each step:

| Step | Profit & Loss | Balance Sheet: customers owe | Ledger: Customer Receivable | Ledger: money |
|------|------|------|------|------|
| Placed, accepted, invoiced (৳31,438) | 0 | 0 | 0 | 0 |
| Wholesaler records ৳5,000 cash before delivery | 0 | 0 * | -5,000 | Cash +5,000 |
| Delivered | +31,438 | +26,438 | +31,438 | 0 |
| Retailer pays ৳3,000 by bank | 0 | -3,000 | -3,000 | Bank +3,000 |
| Retailer receives the goods, the rest in cash | 0 | -23,438 | -23,438 | Cash +23,438 |
| Return of ৳4,130 settled | -4,130 | 0 * | -4,130 | 0 |
| Second order: one of two invoices delivered (৳8,600) | +8,600 | +8,600 | +8,600 | 0 |
| The other invoice cancelled (৳8,260) | 0 | 0 | 0 | 0 |

\* This run showed the Balance Sheet missing the advance and the return. It now
uses the ledger's own balance, and the two agree: ৳113,328.37.

## Also corrected in the reports

Profit & Loss and the Balance Sheet counted sales from every active order. They
now count delivered invoices less returns, so nothing is counted twice and
goods still on the way are not a sale. For the test wholesaler, Profit & Loss
(৳207,958.37) equals Wholesale Sales in the ledger.

## Pictures (after)

| | |
|---|---|
| Transactions | ![Transactions](1-transactions.png) |
| Transactions, phone | ![Transactions on a phone](2-transactions-phone.png) |
| Ledger | ![Ledger](3-ledger.png) |
| Profit & Loss | ![Profit and Loss](4-profit-loss.png) |
| Balance Sheet | ![Balance Sheet](5-balance-sheet.png) |

No "before" pictures: the older test sales were already added to Finance when
these were taken. Before, Transactions showed only the three POS sales.

## To know

- **When this goes live:** run migration 0126, then once
  `packages/api/src/scripts/book-order-sales.ts`. It adds the sales, payments
  and returns from before, and is safe to repeat. Without it, paying an old due
  makes Customer Receivable too low.
- A return on an invoice that is already paid leaves the customer in credit
  (they owe less than nothing). Giving the money back is still entered by hand.
- The cost of the goods is not recorded, the same as for POS sales, so Profit &
  Loss shows sales without their cost.
- The Balance Sheet for a past date still shows today's account balances. It
  did this before for cash and payables; now for receivables too.
- Not tried with a real order: money entered by a rider, and the old Collect
  Due and Complete Payment actions. No page uses these for wholesale orders.
