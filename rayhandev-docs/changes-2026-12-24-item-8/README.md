# Item 8: the consumer's My Orders (24 December 2026)

From the 23 December meeting: bring My Orders in line with the new order pages,
but simpler and nicer. Plan:
[client-review-2026-12-23.md](../client-review-2026-12-23.md).

Tested with LPG products only.

## My Orders

- One list. Each row has the main product with its picture, size, New or
  Exchange, the amount, order number, date and status. The whole row opens the
  order.
- The tabs have names on a phone too (they were icons only).
- 30 orders a page, with the same footer as every other list.
- Each stage has its own colour. An order the shop refused reads "Not accepted"
  (it read "Cancelled").

![My Orders on a phone](1-list-phone.png)
![My Orders on a computer](3-list-desktop.png)

## One order

- The delivery or pickup code is at the top when it is needed.
- Tracking looks the same as on the shop's and wholesaler's order pages. An
  order that was cancelled stops there. The shop's note is beside the status.
- Items: New or Exchange, and "Give back 1 empty cylinder" until the order is
  delivered.
- Order information: date, shop, address, rider and phone numbers to tap.
- No Payment box. "Cash on delivery" is one line in Order information.

![An order on a phone](2-order-phone.png)
![An order on a computer](4-order-desktop.png)

The order page inside a store's own site is the same page, so it changed too.

## Also fixed

- **Wholesaler stock list:** stoves, regulators, hoses and clamps were counted as
  "Cylinder". They are counted as units now.
- **Account menu:** an error on every account page while it loaded.

## LPG test data

`packages/api/src/scripts/dev-seed-lpg.ts` fills the local database. With
`--orders` it also adds LPG orders at every stage.

| Category | Sub category | Products |
|----------|--------------|----------|
| LPG | Cylinder | Bashundhara, Omera, Beximco, TotalGaz, Jamuna, Fresh, BM; 5.5 to 45 KG, New and Exchange |
| Accessories | Regulator, Hose Pipe, Hose Clamp | RFL and IGT regulators (20 and 22 MM), RFL hose (6 and 10 FT), RFL clamp |
| Gas Stove | 1 Burner, 2 Burner | RFL, Gazi, Walton; for LPG or NG (line gas) |

Exchange prices follow the government (BERC) rate for December 2026: ৳2,135 for
12 KG. New adds the empty cylinder. Cylinder, accessory and stove prices are
estimates, and not every size is one the brand really sells.

## Question for Rony

Is one line for payment ("Cash on delivery") right, or should payment not be
shown at all?
