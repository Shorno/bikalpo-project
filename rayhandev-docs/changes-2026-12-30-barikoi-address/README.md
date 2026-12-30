# Checkout address from Barikoi (2026-12-30)

No database change.

## What changed
- **Checkout, the buyer's profile and the address book** now get the address of a map pin from Barikoi, like the shop's profile. If Barikoi does not answer, they use OpenStreetMap as before.
- **Postal code:** we never asked Barikoi for it, so it stayed empty. It is now filled in for buyers and shops.
- **Thana** is filled in on the buyer's profile too.
- **Errors are no longer hidden.** A wrong key or a used-up limit looked the same as "nothing found". Now the page says that the address search is not working, and the server log gives the reason (never the key).

The map picture itself is still OpenStreetMap on every page.

## The same pin in Mohakhali

| | Address |
|---|---|
| Before (OpenStreetMap) | 48 Bir Uttam A. K. Khandakar Road, Gulshan 1, Dhaka District |
| Now (Barikoi) | Square Center, House 48, Bir Uttam AK Khandaker Road, Wireless Gate, Mohakhali, Dhaka |

| Checkout now | When Barikoi refuses the key |
|---|---|
| ![](checkout-now.png) | ![](checkout-search-down.png) |

Shop profile, postal code 1212 filled in:

![](shop-now.png)

Shop profile when Barikoi refuses the key:

![](shop-search-down.png)

## Checked
On the local database, once with the real key and once with a wrong key: checkout, the buyer's profile and the shop's profile, with "Use GPS" and with the address search. The position was set by the test, not by a real GPS. No order was placed and nothing was saved. The address book form uses the same part but was not opened.

## Not changed
- With a saved address at checkout, "Use GPS" moves the pin but keeps the saved address text.
- Barikoi still depends on the key and plan of the Barikoi account.
