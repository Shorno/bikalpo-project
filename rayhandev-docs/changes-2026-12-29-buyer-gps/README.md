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

## Follow-up: "blocked" after allowing it
Reported after the first version went live: checkout still said location is blocked although it had been allowed. Two faults:
- The message stayed after location was allowed, until Use GPS was pressed again. Now the page notices the change and finds the location by itself.
- The browser gives the same error when the phone or computer does not let the browser app use location. The message blamed the site. Now it says to turn on location for the browser in the phone or computer settings. The shop's profile form shows the same message.

| Blocked first, then allowed: found without a press | The device refuses the browser |
|---|---|
| ![](allowed-after.png) | ![](device-refuses.png) |

Blocking and allowing was tested with the browser's real permission (the position itself was set by the test). The device refusal was simulated.

### Checked in the real Edge browser on the office PC
- The site was allowed, but Edge refused at once ("User denied Geolocation"). Windows has location on, with no answer recorded for Edge. This is the second fault above.
- That PC has only a network cable. Windows guesses its place from the internet connection, up to **50 km** off.
- So a location more than 5 km off is no longer used. The page says "This device cannot find your exact place. Search for your address or tap the map." The shop's map has the same rule.

## Good to know
- The address book in My Account uses the same map, so it has the same changes. There the search sets only the pin; the address fields are still typed by hand.
- A computer without GPS stays inexact. The warning and the search are the answer to that.

## Checked
- As the test buyer on a phone-size screen: GPS too slow, blocked, inexact and outside Bangladesh; search, search with Enter, a typed address, and GPS answering after the buyer picked a place. Search also on a computer.
- The GPS answers were simulated in the browser. **Not tested on a real phone.**
- The address book: GPS and search. Nothing was saved, and no order was placed.
- Seven GPS tests pass, four of them new. Website type check: no errors.

## Code
`components/shared/address-picker.tsx`, `lib/browser-geolocation.ts`, `components/checkout/checkout-view.tsx`.
