# Changes of 22 December 2026, part 2: before and after

Items 15 to 23 from the 21 December meeting with Rony. The full list is in
[client-review-2026-12-21.md](../client-review-2026-12-21.md).

**W** = wholesaler portal, **R** = retailer portal.

To open the pages yourself:

- Retailer: http://shop.bikalpo.localhost:3101
- Wholesaler: http://warehouse.bikalpo.localhost:3101
- Consumer site and the wholesaler's store: http://bikalpo.localhost:3101 and http://bikalpo.localhost:3101/w/algoverse

| # | Change | Where to look |
|---|--------|---------------|
| 15 | Delivery cost comes from the products | W + R → POS, both checkouts |
| 16 | One cart look, with size and New/Exchange dropdowns | Consumer cart, R → a wholesaler's store |
| 17 | Check Out opens its own page | R → a wholesaler's store → cart → Check Out |
| 18 | Checkout page as in `Check out.pdf` | Consumer checkout, R checkout |
| 19 | A retailer can order with stock 0 | R → a wholesaler's store |
| 20 | Invoice made from the order itself | R → Order List → an order |
| 21 | No account twice, Cash on Hand first | W + R → Finance → Categories |
| 22 | A paid bill shows in Cash on Hand history | W + R → Daybook → Bill, then Categories → Account History |
| 23 | POS money reaches Finance | W + R → Finance → Transactions and History |

**Tested with a real order:** ORD-261222-00001, retailer to wholesaler (see "Test order" at the end). Consumer orders, invoices, bills and POS sales were not saved while checking, because this computer uses the live database. See "Still to test".

---

## 15. Delivery cost from the products

- **Before:** the seller typed the delivery cost by hand.
- **After:** turning Delivery on fills in cost per unit × quantity, added up over the products. In POS the seller can type over it. Turning Delivery off makes it 0.

Products set to Per KG count the weight. Fixed Per Order and Area Based are charged once per order, the highest one in the cart. Free adds nothing. All other methods count units, as Rony asked.

A product with no delivery cost adds nothing. The wholesaler picture shows 0.00 for that reason.

| | Before | After |
|---|---|---|
| Retailer | ![](images/15-pos-delivery-before.jpg) | ![](images/15-pos-delivery-after.jpg) |
| Wholesaler | ![](images/15-w-pos-delivery-before.jpg) | ![](images/15-w-pos-delivery-after.jpg) |

## 16. One cart look

- **Before:** the two carts looked different from each other and from POS. The size could not be changed in the cart.
- **After:** both carts use the POS line: name, size, product ID, quantity, rate. Size and New/Exchange are dropdowns, and the price changes with them.

| | Before | After |
|---|---|---|
| R buying from W | ![](images/16-store-cart-before.jpg) | ![](images/16-store-cart-after.jpg) |
| R buying from W, phone | ![](images/16-store-cart-phone-before.jpg) | ![](images/16-store-cart-phone-after.jpg) |
| Consumer | ![](images/16-consumer-cart-before.jpg) | ![](images/16-consumer-cart-after.jpg) |
| Consumer, phone | ![](images/16-consumer-cart-phone-before.jpg) | ![](images/16-consumer-cart-phone-after.jpg) |

## 17. Check Out opens a page (R buying from W)

- **Before:** the order was completed inside the cart drawer (first picture of item 16).
- **After:** the cart has only the products and Check Out. The button opens a full page.

| Computer | Phone |
|---|---|
| ![](images/17-w-checkout-after.jpg) | ![](images/17-w-checkout-phone-after.jpg) |

## 18. Checkout page

- **Before:** City, Area, saved address, partial payment, bKash/Nagad, invoice name, phone and email.
- **After:** the client's layout. Name, phone, street address, note, map, promotion code and payment on the left. The products and totals on the right.

| Choice | What happens |
|---|---|
| Pay now | Cash, Bank or Online pay opens, with a Payment ref box |
| Pay later, COD | Nothing more opens, and the whole amount is due |
| Delivery off | The buyer collects it: no address, no map, no charge |

The map starts at the buyer's current location if the browser allows it. The pin can be dragged. The seller sees the payment choice and the Payment ref on the order.

| | Before | After |
|---|---|---|
| Computer | ![](images/18-consumer-checkout-before.jpg) | ![](images/18-consumer-checkout-after.jpg) |
| Phone | ![](images/18-consumer-checkout-phone-before.jpg) | ![](images/18-consumer-checkout-phone-after.jpg) |

Pay now selected:

![](images/18-pay-now-after.jpg)

## 19. Ordering with stock 0

- **Before:** products with no stock were hidden, and the server refused the order.
- **After:** every active product with a price is listed and can be ordered in any quantity. No stock number or warning is shown.

The wholesaler still needs stock to **accept** the order. Without it they see "Not enough stock… Add stock or lower the quantity".

| Before | After |
|---|---|
| ![](images/19-w-store-before.jpg) | ![](images/19-w-store-after.jpg) |

## 20. Invoice from the order (R)

- **Before:** the invoice was made on a separate Dispatch Orders page.
- **After:** the order page has everything: create the invoice, Order Complete, View Invoice, Cancel Invoice. Dispatch Orders is gone from the menu, and its old link opens the Order List. One order has one invoice. It reaches Sales only after Order Complete.

| | Before | After |
|---|---|---|
| Order | ![](images/20-order-approved-before.jpg) | ![](images/20-order-approved-after.jpg) |
| Phone | ![](images/20-order-phone-before.jpg) | ![](images/20-order-phone-after.jpg) |
| Order List | ![](images/20-order-list-before.jpg) | ![](images/20-order-list-after.jpg) |
| Dispatch Orders | ![](images/20-dispatch-before.jpg) | ![](images/20-dispatch-after.jpg) |

Order Complete window:

![](images/20-create-invoice-after.jpg)

## 21. Categories: no account twice

- **Before:** Cash on Hand, Supplier Advance and others were listed twice.
- **After:** each account once, with Cash on Hand, Bank Account and Online Banking at the top. No live data was deleted; the list joins the copies.

The wholesaler's list also has **Online Payment**. That is not a copy: it is Algoverse's bKash Merchant account, renamed earlier. New POS online money goes to Online Banking.

| | Before | After |
|---|---|---|
| Retailer | ![](images/21-r-categories-before.jpg) | ![](images/21-r-categories-after.jpg) |
| Wholesaler | ![](images/21-w-categories-before.jpg) | ![](images/21-w-categories-after.jpg) |

## 22. A bill paid from Cash on Hand

- **Before:** every bill was saved as due, and the chosen account was dropped. It never showed in Cash on Hand history.
- **After:** the bill is paid from the chosen account and shows in its history. If the account has too little money, the bill is refused.

The old 500 Utility Bill (INV-2026-001) is still saved as due. It shows in the history only if it is entered again.

![](images/22-cash-history-after.jpg)

## 23. POS and Finance

- **Before:** retailer POS sales never reached Finance. The wholesaler's Transactions page said "Coming Soon", and the wholesaler had no History page.
- **After:** Cash goes to Cash on Hand, Bank to Bank Account, Online Payment to Online Banking. New sales show in Transactions and History, for both.

Two things to know:

- The 11 older retailer POS sales (৳110,440) were not added to Finance. Only new sales are.
- The wholesaler's Profit & Loss and Balance Sheet counted each POS sale three times. They now count it once, so those figures go down.

| | Before | After |
|---|---|---|
| R Transactions | ![](images/23-r-transactions-before.jpg) | ![](images/23-r-transactions-after.jpg) |
| W Transactions | "Coming Soon" | ![](images/23-w-transactions-after.jpg) |
| W History | No page | ![](images/23-w-ledger-after.jpg) |

R Transactions on a phone:

![](images/23-r-history-after.jpg)

---

## Test order

ORD-261222-00001 was placed on the live database on 22 December, from Shorno XYZ to Algoverse, ৳10,166, Pay now with Cash, Payment ref TEST-REF-1. It was left open as Submitted. Its note says TEST ORDER.

- Delta 35 KG had stock 0 and the order still went through. To accept it, Algoverse has to add stock for Delta 35 KG first.
- Size, New/Exchange, prices, total, map location, note and Payment ref were all saved.
- Paid is still 0 and Due is ৳10,166. The payment waits until the wholesaler records that the cash was received.

| Retailer sees | Wholesaler sees |
|---|---|
| ![](images/24-test-order-retailer.jpg) | ![](images/24-test-order-wholesaler.jpg) |

## Still to test

These save real records, so they were not done:

1. Accept the test order and record the cash payment as the wholesaler.
2. Place a consumer order with Pay now. The test consumer has an open order (ORD-261219-00001), which has to be completed or cancelled first.
3. Create an invoice from a new order, then Order Complete, and see it in Sales.
4. Enter a small Daybook bill from Cash on Hand and see it in the history.
5. Complete one retailer POS sale and see it in Transactions.
