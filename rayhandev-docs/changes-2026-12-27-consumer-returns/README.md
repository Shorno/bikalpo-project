# Consumer returns reach Finance (2026-12-27)

**Before:** when a consumer returned delivered goods, the stock went back, but the retailer's sale and the customer's due stayed the same. The admin also could not approve a return: the button was missing from the page.

**Now:** approving the return does what Rony's CONSUMER document asks for (Step 19, Sales Return): the stock goes back, the sale is reversed, and the cost of the goods is reversed. The amount comes off the customer's due.

## Example (local copy, not the live shop)
Order ORD-261224-00071, ৳2,219, nothing paid. The customer returns a gas regulator of ৳340.

| Page | Before | After |
|---|---|---|
| Profit & Loss, Product Sales | 48,755.00 | 48,415.00 |
| Profit & Loss, Cost of Goods Sold | 41,398.95 | 41,092.95 |
| Receivable | 5,120 | 4,780 |
| Sales Report, Return | 0 | 340 |
| Sales Return list | Pending | Completed |

## Rules
- Same settlement as the wholesaler's returns. The return first comes off what is still due.
- If the customer had already paid, the return's note says how much to give back. The money itself is entered by hand, as on the wholesaler's side.
- Restock Items not ticked: the goods stay a cost, because they are not in the stock again.
- An order that is not delivered cannot be returned, and nobody can return more than was delivered.
- On an order with a discount, a part return uses the normal price of the goods. All returns together never go over what the goods were sold for.
- On the retailer's list such a return now says "Completed". It would have said "Cancel Order".

## Good to know
- Only the delivery man's app can start a consumer return, and only for orders that rider delivered. When the shop completes the delivery itself, nobody can start one yet.

## How it was checked
- The full retailer order test (local copy) now returns an unpaid order, a paid order, too many goods, and the same return twice. After each one, Profit & Loss, Balance Sheet, Sales Report, Receivable and Financial Overview agree.
- The wholesaler, stock and report tests still pass.
- Live data (only read): the wholesaler's figures are the same as before the change. The retailer's differ only by four orders delivered on the live site during the work.

## Code
- `packages/api/src/services/return-settlement.ts`: takes a return off the dues; the wholesaler and the consumer returns both use it.
- `packages/api/src/routers/returns.ts`: the admin's approval.
- `packages/api/src/services/stock-cost.ts`: goods not put back stay a cost.
- `apps/web/components/features/returns/process-return-dialog.tsx`: the missing button.

## Pictures (local copy)
| Admin approves | Retailer's Sales Return |
|---|---|
| ![](admin-approve.png) | ![](retailer-returns.png) |

| Return details | Sales Report |
|---|---|
| ![](retailer-return-details.png) | ![](retailer-sales-report.png) |

![](retailer-profit-loss.png)
