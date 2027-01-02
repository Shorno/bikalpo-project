# Checkout with a Seller ID, and the customer's payment (2027-01-02)

Part 4 of Rony's open order PDF ("ID (3).pdf").

## Checkout
| | Picture |
|---|---|
| An open order cart has a Seller ID box: type the ID or scan a QR or barcode | ![](1-seller-id-box.jpg) |
| A product the seller doesn't have in stock turns red; remove it to go on | ![](2-missing-product.jpg) |
| When the seller has everything, it is a direct order with that seller's prices | ![](3-direct-order.jpg) |

- No seller picked: the order goes out as an open order, as before.
- **Remove** takes the seller off again and the cart is an open order.
- The box takes the Seller ID (SELLER-2026-000001), the store name from its link, or the full store link.
- **Paid** and **Due** are gone from the retailer's checkout. The last row is **Grand Total**. The wholesaler's checkout keeps Paid and Due.
- After Place order the order page opens at once. The Thank you page and the message are gone; old links to it open the order.

## Order page
| | Picture |
|---|---|
| On the right: items and amounts, payment with its reference, map | ![](4-order-page.jpg) |
| Open order: the customer pays after the shop accepts | ![](5-pay-after-accept.jpg) |

- Before, the page showed only "Bank". Now it shows "Bank - TX-778812".
- An open order can't be paid before the shop accepts it, and only once. The shop sees the method and reference on its own order page.

| Phone: seller | Phone: checkout | Phone: order page |
|---|---|---|
| ![](phone-seller.jpg) | ![](phone-checkout.jpg) | ![](phone-order-page.jpg) |

## Fixed on the way
A chosen open order was saved with ৳0 due, so it counted as paid once delivered and the shop could not record a payment for it. New ones now keep their due. Open orders chosen before this change still have ৳0 due.

## To know
- The stock check runs only for a seller picked with the Seller ID box. A cart filled on a store's own page is still never blocked by stock (rule of 2026-12-23).
- Shops have no page that shows their Seller ID as a QR yet, so there is nothing to scan until one is printed.
- New packages: `@zxing/browser` and `@zxing/library` read the QR and barcodes.
