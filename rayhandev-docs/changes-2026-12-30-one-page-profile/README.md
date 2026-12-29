# One-page profile (2026-12-30)

Item 14 of [client-review-2026-12-27.md](../client-review-2026-12-27.md).

**Database change:** three new optional fields on saved addresses: division, district and upazila. Saved addresses stay as they are.

## What was wrong
- A buyer's details, addresses and password were on three separate pages.
- Checkout did not use the saved addresses at all; the buyer typed the address every time.

## Now
**Profile**
- Two tabs, Home Address and Delivery Address, each with one saved address.
- Name, phone, email and WhatsApp are the same in both tabs.
- Division, District, Upazila / Thana and Area are the dropdowns of the retailer's profile, followed by the full address, the map and "Open in Map".
- One Update button saves the details and both tabs together. If something is missing in the other tab, that tab opens.
- The password is at the bottom, with the date of the last change and "Reset with OTP".

**Menu**
- Address Book and Security are gone for buyers. Their old links open the profile page.
- The retailer's own Address Book and Security pages are unchanged.

**Checkout**
- Starts with the default address, its name, phone and map pin.
- With two or more saved addresses, "Deliver to" picks another one.
- A saved address without a map pin does not take the place where the buyer is standing.

**Older addresses**
- Nothing is deleted. One called "Office" or "Other" shows under Delivery Address.
- More than two: the rest can still be picked at checkout.

| Before: Profile | Before: Address Book | Before: Security |
|---|---|---|
| ![](profile-before.png) | ![](addresses-before.png) | ![](security-before.png) |

| Now: one page | Now: password | Now: menu |
|---|---|---|
| ![](profile-after.png) | ![](password-after.png) | ![](menu-after.png) |

| Checkout starts with the default address | Another address can be picked |
|---|---|
| ![](checkout-after.png) | ![](checkout-list-after.png) |

**On a computer**

![](profile-computer-after.png)

## Still open
- Buyers who signed up with a phone number have no email, and email cannot be changed. Rony's drawing marks it as required.
- A new full name is used for orders, but "Hello, …" in the menu still shows the sign-up name.
