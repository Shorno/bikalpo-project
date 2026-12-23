# Item 9: detail pages checked (24 December 2026)

From the 23 December meeting: check each yellow-marked list and its detail page
for missing or wrong information. Plan:
[client-review-2026-12-23.md](../client-review-2026-12-23.md).

**W** = wholesaler portal, **R** = retailer portal.

## How it was checked

- 15 lists, with their detail pages and View windows, on desktop. Eight of the
  main screens again on a phone.
- Every row of the Purchase Orders, Order List, Invoicing and Sales lists was
  compared by a script with the saved orders, invoices, payments and returns.
- Test records added for this: returns at every step, estimates, a wholesaler
  buying from another, part payments, charges, an edited quantity, one order in
  two invoices, cancelled invoices.

## Wrong, now fixed

| # | Page | What was wrong | Now |
|---|------|----------------|-----|
| 1 | W → Order List | An order with one of two invoices delivered read "Delivered"; its own page read "Delivering" | Both read "Delivering" |
| 2 | W → Order List | Status filter had no Delivering, Delivered, Cancelled or Cancel Order, and "Rejected" returned every cancelled order | Each status finds its own orders |
| 3 | W → Order List | The Estimate tab counted 1 order but could not be clicked | It opens |
| 4 | W → Invoicing | Amount left out delivery and other charges, so it did not match the Order List (৳24,480 against ৳24,690) | The same amount on both |
| 5 | W + R → order page | Order Tracking showed a delivered time while an invoice was still to be delivered | No time until all is delivered |
| 6 | W + R → Returns | Between midnight and 6 AM a return's number carried the day before | The Bangladesh date |
| 7 | R → order made from an estimate | Quantity read "10 Legacy" | "10" |
| 8 | W → order made from an estimate | A ৳200 discount became 3.24%, so ৳199.91 and a total of ৳5,970.09 | ৳200 and ৳5,970 |
| 9 | Order made from an estimate | Saved with a due of ৳0 | The due is the order's total |
| 10 | W → Sales, return requests | A wholesaler customer showed as the owner's name | The business name |
| 11 | W + R → Purchase Orders | A supplier with only cancelled orders showed as "Unknown supplier" | Its name |
| 12 | W + R → Estimates, phone | The ID was cut before the part that differs ("20261224-M5…") | "261224-M5OH" |

One more, in the database setup and not on a page: a new PostgreSQL takes the time
zone of its PC, which put new records 6 hours ahead. The local database is
corrected and `db:setup` now sets UTC.

### 1 and 3. Order List
![Order List before and after](1-order-list.png)

### 4. Invoicing amount
![Invoicing before and after](2-invoicing.png)

### 5. Order Tracking
![Order Tracking before and after](4-tracker.png)

### 6. Return number
The two numbers in the first picture also come from the time zone problem above.

![Return before and after](3-return-number.png)

### 7. Order from an estimate, retailer
![Retailer's order before and after](5-estimate-order-buyer.png)

### 8. Order from an estimate, wholesaler
![Wholesaler's order before and after](6-estimate-order-seller.png)

### 10. Customer name in Sales
![Sales before and after](7-sales-name.png)

## Questions for Rony (not changed)

1. **R, delivered consumer order.** Order Complete marks it paid, but no payment is
   recorded, so the pages show Paid ৳0 and the full amount due. Does Order Complete
   mean the cash was received? Needed before sales go into finance (item 10).
2. **W, Sales.** A cancelled invoice is listed like any other sale, with its full
   amount. The retailer's Sales leaves it out. Hide it, or mark it "Cancelled"?
3. **Purchases typed in by hand** are on the supplier's page only, not in Purchase
   Orders. Should they be in that list too?
4. **Refunded return.** The order still shows Return Amount ৳0. Should it show the
   refunded amount?
5. **Cancelled order.** The reason is on the return only. Show it on the order too?

## Right, nothing to change

Purchase Return, Purchase Estimate, Sales Estimate, Delivery and Sales Return
details, the View windows, payments, dues and footers all matched the records.
