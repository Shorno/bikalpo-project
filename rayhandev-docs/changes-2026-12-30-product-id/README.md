# Product ID on the buyer's pages: 13 digits, no brand

Asked by the user on 2026-12-30. Built and tested on the local site.

## The format

`0401010200102` = Bashundara LPG Cylinder, 12 KG, Exchange (the product live today)

| Part | Digits | Example |
|---|---|---|
| Type | 2 | 04 Gas |
| Category | 2 | 01 LPG |
| Sub category | 2 | 01 Cylinder |
| Product | 2 | 02 |
| Always 0 | 1 | 0 |
| Size | 2 | 01 = 12 KG |
| New or Exchange | 2 | 01 New, 02 Exchange, 00 for products without New / Exchange |

It is the same ID that is already on the barcode, the invoice and the order.
Before, buyers saw a 10-digit ID that ended in the brand (`0401010204`).

## What changed

- Product page on the main site, in a seller's store and in a wholesaler's store: the ID follows the size and New / Exchange the buyer picks.
- Cart and checkout, for consumers and for business buyers: each line shows the ID of its own size and type, and changes with them.
- On a phone the ID in the title goes to its own line; it was cut off before.

Product cards show no ID, as before.

## Good to know

The brand is not in the ID, so Omera 12 KG Exchange and Bashundhara 12 KG Exchange under the same product have the same ID. The brand is shown on its own line on the page.

## Pictures

| Before (live site) | After |
|---|---|
| ![Seller store before](before-store-phone.png) | ![Seller store after](store-phone.png) |
| ![Wholesaler store before](before-wholesaler-desktop.png) | ![Wholesaler store after](wholesaler-desktop.png) |

Main site and checkout, after:

| Main site | Checkout |
|---|---|
| ![Main site](main-phone.png) | ![Checkout](checkout-phone.png) |
