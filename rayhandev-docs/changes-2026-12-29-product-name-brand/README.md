# Create Product: name and brand (2026-12-29)

Item 5 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). Admin, retailer and wholesaler. No database change.

## What was wrong
"LPG Cylinder" already existed, and the screen refused it with no way forward. So the brand was typed into the name, and the product became "Bashundhara Bashundara LPG Cylinder": a second copy of a product we already had.

## Now
1. **The same name works for another brand.** Choose "LPG Cylinder" and add your brand to it.
2. **The same name with the same brand is not added twice.** The brand shows as "Already added" and opens that product, to add a size there.
3. **A brand typed in the name is asked about,** also when misspelled. "Use" takes the brand out, "Keep" leaves it, because "Fresh Milk" can be a real name.

The full name is still brand + name. The chosen brand is no longer written twice when it is spelled a little differently at the start or end of the name.

| Before | 1. Existing name |
|---|---|
| ![](before-phone.png) | ![](existing-name.png) |

| 2. Same brand | 3. Brand in the name |
|---|---|
| ![](same-brand.png) | ![](brand-in-name.png) |

Admin, before and now:

![](before-admin.png)
![](admin.png)

## Tested on the local database
- The three steps: on a phone in all three portals, on a computer for admin and wholesaler.
- Admin added Bashundhara under LPG Cylinder: saved as "Bashundhara LPG Cylinder" with the Product ID the shops already use (0401010104).
- Retailer added a new brand, Petromax: saved as "Petromax LPG Cylinder".
- The server refuses the same things as the screen.

## Good to know
- A brand that is not in the brand list yet cannot be recognised. Brands of 5 letters or fewer are caught only when spelled the same.
- A name another store added must be approved by admin before others can use it.
- When admin picks a name that only has the built-in picture, the picture is left empty and must be uploaded.
- The wrong product already on bikalpo.com is not changed by this. Cleaning it up is described in [product-name-and-brand.md](../product-name-and-brand.md) and needs Rony's price.
