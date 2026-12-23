# Offers on the store pages, 2026-12-23

Three fixes, checked in the browser with the retailer shop Shorno XYZ.

## 1. Public store: a line for offers a product card can't show

An offer that needs an order total, or several units, has no single product to
sit on, so customers never saw it. It is now one short line above Categories.

| Before | After |
| --- | --- |
| ![Before](images/public-store-before.jpg) | ![After](images/public-store-after.jpg) |

Phone:

![Public store on a phone](images/public-store-after-phone.jpg)

## 2. My Store shows the same offers as the public store

Before, My Store showed no offers at all. Now it has the same "Save 5%" tag,
the offer price with the old price crossed out, and the same line.

![My Store](images/my-store-after.jpg)

Phone:

![My Store on a phone](images/my-store-after-phone.jpg)

## 3. "Limit reached" for used-up offers

An offer whose uses had run out still showed as Active. It now has a red dot in
the list, "Limit reached" in View, and its own choice in the Status filter (also
on Offer Performance). Raising the limit makes it Active again. The wholesaler's
offer pages use the same code.

![Offers list](images/offers-list-after.jpg)

![Offer View](images/offer-view-after.jpg)

![Status filter](images/offers-filter-after.jpg)

## Test data kept in the database

- Offer 12, "TEST offer tag" (OFF-TESTTAG1): 5% off "Bashundhara TEST Delivery Cyl"
  in Shorno XYZ, ends 31 Dec 2026.
- The delivery-charge test products and orders from earlier the same day.

## Seen, not changed

My Store shows a gas cylinder's full price, while the public store opens on the
exchange price (Bengal 10 KG: ৳1,300 against ৳1,000).
