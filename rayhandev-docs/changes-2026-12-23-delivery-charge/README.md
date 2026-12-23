# Delivery charge per quantity: before and after (23 December 2026)

Tested with one new product in each shop and one real order on each side.

| Order | Customer → seller | Cost per unit | Ordered | Accepted | Invoice |
|---|---|---|---|---|---|
| ORD-261223-00003 | Consumer → retailer | ৳30 | 6 = ৳180 delivery, ৳7,380 total | 4 = ৳120 delivery, ৳4,920 total | INV-261223-1-00003, ৳4,920 |
| ORD-261223-00002 | Retailer → wholesaler | ৳50 | 10 = ৳500 delivery, ৳10,500 total | 5 = ৳250 delivery, ৳5,250 total | INV-261223-1-00002, ৳5,250 |

## 1. Cart and checkout

The delivery charge follows the quantity.

| Quantity | Consumer cart (৳1,200 + ৳30) | Retailer cart (৳1,000 + ৳50) |
|---|---|---|
| 1 | ৳30, total ৳1,230 | ৳50, total ৳1,050 |
| 2 | ৳60, total ৳2,460 | ৳100, total ৳2,100 |
| 6 / 10 | ৳180, total ৳7,380 | ৳500, total ৳10,500 |

| Consumer, 6 units | Retailer, 10 units |
|---|---|
| ![](images/consumer-cart-6.jpg) | ![](images/retailer-cart-10.jpg) |
| ![](images/consumer-checkout-6.jpg) | ![](images/retailer-checkout-10.jpg) |

## 2. Seller accepts a smaller quantity

- **Before:** the delivery charge stayed at the ordered quantity.
- **After:** it follows the accepted quantity. If the seller types a delivery charge, that amount stays.

| | As ordered | Smaller quantity typed |
|---|---|---|
| Retailer | ![](images/retailer-accept-6.jpg) | ![](images/retailer-accept-4.jpg) |
| Wholesaler | ![](images/wholesaler-accept-10.jpg) | ![](images/wholesaler-accept-5.jpg) |

## 3. Wholesaler Invoicing page

- **Before:** it always started on Self Pickup, so the ৳250 delivery charge became ৳0.
- **After:** it starts on what the customer chose at checkout. Pickup orders still start on Self Pickup.

| Before | After |
|---|---|
| ![](images/invoicing-before.jpg) | ![](images/invoicing-after.jpg) |

## 4. Product form

A warning shows when Free Delivery is selected but a cost is typed. A hint shows when another method is selected but the cost is empty.

![](images/free-delivery-warning.jpg)
