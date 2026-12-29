# Open order pages look like the normal order pages (2026-12-30)

Item 15 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## Now
- **Open Orders list** is the same list as My Orders: picture, name, price, number, date, status. Tabs: All, Active, Accepted, Closed.
- **One open order** is the same page as a normal order: steps, items, address with the map, totals, and "Report an issue".
- **Shop offers** is one extra box. While the buyer can still choose it stands above the items; after that, below the order.
- **Before a shop is chosen** the price is called "Estimated price", because each shop sends its own price.
- **Choose** opens the whole offer (items, discount, delivery, total). **Accept offer** places the order.
- After that the order follows the normal steps, up to Delivered and Reorder.
- The page is now inside the account pages (`/account/open-orders/…`). Old links still work.

How open orders work has not changed: same times, same shops, same prices.

## Phone

| Before | Now |
|---|---|
| ![](list-before.png) | ![](list-after.png) |
| ![](waiting-before.png) | ![](waiting-after.png) |
| ![](choose-before.png) | ![](choose-after.png) |
| ![](accepted-before.png) | ![](accepted-after.png) |

| The offer before accepting | Nobody answered in time |
|---|---|
| ![](offer.png) | ![](no-offers.png) |

## Computer

Before:

![](computer-list-before.png)

![](computer-choose-before.png)

Now:

![](computer-list-after.png)

![](computer-choose-after.png)

## Tested
With real LPG requests on the test database: waiting, choosing, accepting, cancelling, no offers, and time run out. "Rahman Gas House" and its offer were added by hand to show two offers, and the Delivered order was set by hand. Normal orders were opened again and look the same as before.
