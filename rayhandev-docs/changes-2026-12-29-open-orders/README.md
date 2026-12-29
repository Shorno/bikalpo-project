# Open orders reach nearby shops (2026-12-29)

Item 1 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## What was wrong
Every open order failed with "No nearby retailer currently has every requested variant in full", even when the shop had the product. The product was never the problem. A shop was only considered when an admin had drawn a delivery area around the buyer **and** assigned the shop to it. The live site has no areas.

## Now
- **Distance decides.** An open order goes to every approved shop with a map pin within 10 km of the buyer's pin. No areas to set up.
- **The shop must have everything.** As before, only shops with every item in full get the request.
- **The message says what is wrong:** no shop near the pin, or no nearby shop with every item in stock. The cart is kept in both cases.
- **One message, not two.** An error at checkout was shown twice.

10 km is one number in the code (`OPEN_ORDER_RADIUS_KM`). Rony still has to choose 5 or 10 km.

| Pin in Chattogram, shop in Mirpur | More than the shop has |
|---|---|
| ![](too-far.png) | ![](not-in-stock.png) |

(The second picture was taken before the double message was fixed.)

| 1. Buyer sends the request | 2. Shop gets it |
|---|---|
| ![](request-sent.png) | ![](shop-request.png) |

| 3. Buyer compares offers | 4. Buyer accepts |
|---|---|
| ![](offers.png) | ![](accepted.png) |

5. The order is in the shop's Orders list:

![](shop-orders.png)

## Before it works on bikalpo.com
**Mirpur Bazar Store must set its map pin once.** It is the only approved shop and has no pin, so buyers would get "No shop within 10 km of your pin takes open orders yet".

## Good to know
- The shop has 2 minutes to answer and the buyer then has 5 minutes to choose. These times are unchanged.
- An area drawn in the admin no longer limits who gets an open order.

## Checked
- On a local copy of the database, not the live one: a full open order from request to offer, accept and the shop's Orders list. The stock went from 40 to 39 and nothing stayed on hold.
- The local copy had no admin catalog products, so one was added there for the test.
- A buyer too far away, and a quantity larger than the stock.
- Not tested: two or more shops answering the same request (there is one approved shop).
- 16 open order tests pass. Website type check: no errors; the API has type errors only in older test files.

## Code
`services/open-order-matching.ts`, `services/open-order-domain.ts`, `routers/customer.ts`, `hooks/use-customer-api.ts`.
