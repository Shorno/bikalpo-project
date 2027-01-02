# Open orders: live offers and the shop's accept (2027-01-02)

Part 2 of Rony's open order PDF ("ID (3).pdf"). No database change.

| Offers show while the time runs | One offer in full |
|---|---|
| ![](offers-live.jpg) | ![](offer-detail.jpg) |
| ![](offers-live-phone.jpg) | ![](offer-detail-phone.jpg) |

| The shop is told at once | The customer's list |
|---|---|
| ![](shop-notice.jpg) | ![](list.jpg) |

## Now
- The customer sees each offer as it comes in and can choose one at any time, also after the offer time until the choosing time ends.
- Each offer shows **Your price** (the platform price), then **Shop offer**.
- If a shop changes its offer just before the customer chooses, the choice is refused and the new total shows.
- The chosen shop must **accept** the order, like a direct order. Until then it is Pending and can be cancelled.
- If the shop rejects, the order ends as "Not accepted" and can be ordered again.
- **Reorder** shows when no offer came, the choosing time ran out, or the shop rejected. It opens checkout with the same products as a new open order.

## Older faults fixed
- Choosing an offer dropped the stock hold, so a later reject, cancel or delivery could not find it. The stock now stays reserved until the order ends.
- After choosing, shops that never sent an offer were listed at 0.
- Bell links of normal orders used the order's internal number, not its order ID.

## To confirm with Rony
- What should happen when the chosen shop rejects? Built: the order ends and the customer reorders.

## Not built yet
- Paying after the shop accepts. Open orders are still cash on delivery.

## Checked on the local database
Two shops answering one order, choosing before and after the time, an outdated total, reject, cancel, reorder, accept, invoice and delivery. Stock was right after each one.
