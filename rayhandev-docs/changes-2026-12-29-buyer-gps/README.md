# The buyer's location at checkout (2026-12-29)

Item 3 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## What was wrong
Checkout asked for GPS once, for 10 seconds, and then gave up. When it opened, it gave up without a word. After pressing Use GPS, a popup said only that it could not get the location. A computer without GPS can be kilometres off (Himayetpur instead of the real place), and nothing warned the buyer.

## Now
- **A second try.** If exact GPS is too slow or not available, checkout asks again in a faster, less exact way.
- **Address search.** The buyer can type an address and choose it from the list. The pin and the address are filled in.
- **A warning when it is inexact.** If the location can be more than 200 m off, the page says by how much and asks the buyer to move the pin.
- **Clear messages on the page, no popups:** location blocked, not found, too slow, or outside Bangladesh.
- **The buyer's choice wins.** If GPS answers late, it does not replace a place the buyer already picked. An address the buyer typed stays as typed.

| GPS too slow, before | Now |
|---|---|
| ![](slow-before.png) | ![](slow-after.png) |

| Inexact location, before | Now |
|---|---|
| ![](far-before.png) | ![](far-after.png) |

| Location blocked, now | Address search, now | Place chosen |
|---|---|---|
| ![](blocked-after.png) | ![](search-list.png) | ![](search-picked.png) |

On a computer:

![](search-computer.png)

## Good to know
- The address book in My Account uses the same map, so it has the same changes. There the search sets only the pin; the address fields are still typed by hand.
- A computer without GPS stays inexact. The warning and the search are the answer to that.

## Checked
- As the test buyer on a phone-size screen: GPS too slow, blocked, inexact and outside Bangladesh; search, search with Enter, a typed address, and GPS answering after the buyer picked a place. Search also on a computer.
- The GPS answers were simulated in the browser. **Not tested on a real phone.**
- The address book: GPS and search. Nothing was saved, and no order was placed.
- Five GPS tests pass, two of them new. Website type check: no errors.

## Code
`components/shared/address-picker.tsx`, `lib/browser-geolocation.ts`, `components/checkout/checkout-view.tsx`.
