# Retailer's order page, step by step, with the customer's OTP (2027-01-02)

Part 3 of Rony's open order PDF ("ID (3).pdf"). It applies to every consumer order of a retailer, open or direct.

| Step | Buttons | Picture |
|---|---|---|
| New order | Accept, Reject, Call | ![](1-new-order.jpg) |
| Accepted | Invoicing, Cancel, Call | ![](2-accepted.jpg) |
| Invoiced | Invoice, Call, OTP box | ![](3-invoiced.jpg) |
| OTP typed | Submit, Call, OTP box | ![](4-submit-phone.jpg) |
| Complete | Invoice, Call | |

## Changed
- **Order Invoice List** and **Payment Summary** are gone from the retailer's order page. The wholesaler's page keeps them.
- Quantities and amounts are read-only.
- Every delivery now has a customer code, from the moment the invoice is made. A delivery man uses the same code. Before, a shop could complete its own delivery without one.
- The Delivery page asks for the same code before Order Complete.
- Exchange orders still ask for the empty cylinders after Submit (kept for now, 2027-01-02).
- "Delivery" in Order Information opens the Delivery page, where a delivery man is assigned or the invoice is cancelled.
- Cancel after accepting gives the stock back, and the customer of an open order can reorder.
- The shop and the delivery man are never sent the code. They have to hear it from the customer.

| The customer's order page | The Delivery page |
|---|---|
| ![](customer-code-phone.jpg) | ![](delivery-page.jpg) |

## Database
Migration `0006_retailer_delivery_code.sql` gives a code to consumer deliveries that are invoiced but not delivered yet. A delivery already on its way keeps the code its customer has.

## To ask Rony
- Delivery Mode and Note / Upload Proof still show before Invoicing. His PDF does not mention them. Choosing Self Pickup there removes the delivery charge.
