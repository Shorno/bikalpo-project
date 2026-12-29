# Order steps and delivery map (2026-12-29)

Items 10 and 12 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## What was wrong
- Every order showed "Out for delivery", also when the shop handed it over itself, and even when it was cancelled before anyone left.
- The order page showed the delivery address as text only.

## Now
**Steps**

| How the order reaches the buyer | Steps |
|---|---|
| The shop hands it over itself | Order placed → Store confirmed → Preparing → Delivered |
| A delivery man brings it | Order placed → Store confirmed → Preparing → **Out for delivery** → Delivered |
| The buyer picks it up | Order placed → Store confirmed → Preparing → Picked up (as in Rony's drawing) |

- "Out for delivery" appears as soon as the shop assigns a delivery man.
- If the shop then hands the order over itself before the delivery man leaves, the step goes away again.
- An order waiting at the shop still says "Ready for pickup" at the top right.

**Map**
- Order information shows a small map of the place the buyer pinned at checkout. Tapping it opens Google Maps.
- An order without a pin, or a pickup, shows no map.

| Handed over by the shop, before | Now |
|---|---|
| ![](shop-before.png) | ![](shop-after.png) |

| Cancelled before anyone left, before | Now |
|---|---|
| ![](returned-before.png) | ![](returned-after.png) |

| Pickup, before | Now |
|---|---|
| ![](pickup-before.png) | ![](pickup-after.png) |

| Brought by a delivery man (keeps the step) |
|---|
| ![](delivery-man-after.png) |

| Computer, before | Now |
|---|---|
| ![](computer-before.png) | ![](computer-after.png) |

## Good to know
- There is no separate third-party delivery in the shop's pages. A third-party delivery man is added in Delivery Team, and then counts as a delivery man.
- The map picture is OpenStreetMap, like the other maps on the site; the credit in its corner is required. The same credit now shows on the admin Area Analytics map.

## Noticed, not changed
When a buyer does not give back the empty cylinder, its price is added to the subtotal, but the page does not say so. In the pictures: item ৳2,135, subtotal ৳3,635.

## Checked
- Local test database, LPG orders. Two orders were run through the shop and a delivery man: accepted, invoiced, assigned, then one left with the delivery man and one was handed over by the shop. The steps were right each time.
- Also opened: delivered, on its way, failed delivery, pickup and cancelled orders, on a phone; three of them on a computer.
- The map stays under the page header and under the Report an issue window.
- 23 step tests pass, four of them new. Type checks: no errors in the changed files.
- Not opened: the admin Area Analytics page.

## Code
- `packages/api/src/routers/helpers/consumer-order-journey.ts`: which steps an order has.
- `apps/web/lib/consumer-order-presentation.ts`: step names.
- `apps/web/components/shop/order-detail-client.tsx`: the map.
- `apps/web/components/shared/static-map.tsx`: the map credit.
