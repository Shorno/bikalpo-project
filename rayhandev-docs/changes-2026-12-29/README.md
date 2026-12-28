# Five small consumer changes (2026-12-29)

Items 4, 7, 8, 9 and 11 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change. Pictures are from the test consumer's existing orders.

## Item 4: Product ID
The product page showed the database row number (`PRD-000064`). It now shows the real 10-digit Product ID, on the main site, a shop's store and a wholesaler's store.

The cart of both stores showed only the first 8 digits, which are the same for every LPG brand. It now shows the same 10 digits as the product page.

| Before | Now |
|---|---|
| ![](4-product-before.png) | ![](4-product-after.png) |
| ![](4-wholesaler-before.png) | ![](4-wholesaler-after.png) |
| ![](4-cart-before.png) | ![](4-cart-after.png) |

## Item 7: Recent Orders on a phone
The amount stays on the right, on the order's own line. On a very narrow phone the status moves down, not the amount.

| Before | Now |
|---|---|
| ![](7-recent-orders-before.png) | ![](7-recent-orders-after.png) |

## Items 8 and 9: My Orders
- **Card:** the number on the picture is how many different products the order has, not the quantity. An order with one product has no number. The size and "+1 more" line is gone.
- **Tabs:** Cancelled and Returned replace Closed. Orders the shop did not accept are under Cancelled. On a phone the tabs slide sideways, and a tapped tab moves into view.

| Before | Now |
|---|---|
| ![](8-9-my-orders-before.png) | ![](8-9-my-orders-after.png) |

| Cancelled tab, phone | Computer |
|---|---|
| ![](9-cancelled-tab.png) | ![](8-9-my-orders-computer.png) |

## Item 11: order totals
Discount, VAT and Other charge always show, ৳0 when empty. The rows follow the order in Rony's CONSUMER document: Subtotal, Discount, VAT, Delivery, Other charge, Total.

| Before | Now |
|---|---|
| ![](11-totals-before.png) | ![](11-totals-after.png) |

## Good to know
- The product shown on a My Orders card is the one with the largest amount, as before. It is also the first one on the order page.
- The retailer's own account pages use the same Recent Orders, My Orders and order screens, so they change too.
- The POS cart still shows the 8-digit ID.

## Checked
- Phone (390 and 340 wide) and computer. No page moves sideways.
- All 32 orders of the test consumer: 1 pending, 18 delivered, 7 cancelled, 6 returned.
- All 21 products of Mirpur Bazar Store have an ID, and no two are the same.
- Website type check: no errors. API: no new errors. Related tests pass, with one new test for the product count.
- Not opened: the retailer's own account pages, and the wholesaler store's cart. Signing in as the retailer on the live database logs that account out on its other devices.
