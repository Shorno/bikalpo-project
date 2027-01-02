# Open orders: the retailer's offer screen (2027-01-02)

Part 1 of Rony's open order PDF ("ID (3).pdf").

| Before (29 December) | After |
|---|---|
| ![](computer-before.png) | ![](computer-after.jpg) |

| Phone | Time is up: only Withdraw | History |
|---|---|---|
| ![](phone-after.jpg) | ![](time-up.jpg) | ![](history.jpg) |

## Now
- A new open order fills the screen on any dashboard page. The cross closes it, and it does not come back by itself. It stays in the Open Orders list.
- Each product shows the store price, the platform price, the Product ID and the stock.
- The customer's totals are on the left and the seller's offer on the right. The seller's totals change while typing.
- **Other charges** is new. It goes on to the customer's offer and the order.
- When the time is up the offer cannot be changed, only withdrawn, until the customer chooses. Withdrawing puts the stock back. If no offer is left, the request closes as "No offers".
- Active and past offers open on the same full screen.

## To confirm with Rony
- The seller's subtotal uses the **store price**.
- **Difference** is the customer's total minus the seller's total. A minus means the customer pays more than the platform price.

## Database
Migration `0005_open_order_other_charge` adds one column to `open_order_bid`.

## Not in this part
The customer still sees prices only after the time is up, and choosing a shop still confirms the order without the shop accepting it. Both are part 2.
