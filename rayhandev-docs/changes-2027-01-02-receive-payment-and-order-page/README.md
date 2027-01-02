# Receive Payment, the customer's order page, and the offer screen (2027-01-02)

From Rony's two messages after he tried a whole open order.

## The shop receives a payment the customer sent
Before, a payment the customer made stayed "waiting" for good and the order stayed due. Now the shop's order page has **Receive Payment**. It opens the same Payment window as **Pay** on the customer's page, filled in for that order, with what the customer paid on top.

| Order page | Payment window |
|---|---|
| ![](receive-button.jpg) | ![](receive-window.jpg) |
| ![](receive-button-phone.jpg) | ![](receive-window-phone.jpg) |

- The button shows once the customer has paid and the invoice is made, before or after delivery. It goes away when the payment is received.
- It is one payment, not two: the customer's own payment is marked received and keeps its reference. Order, invoice, customer page and Finance follow.
- Pay on the customer's page does the same when the customer had already sent the payment, for a wholesaler too.
- Who may press it: the same people who may use Pay on the customer's page.
- Cash on delivery has nothing sent, so no button. It is recorded with Pay on the customer's page, as before.

## The customer's order page
| Before | After |
|---|---|
| ![](order-before.png) | ![](order.jpg) |
| ![](order-phone-before.png) | ![](order-phone.jpg) |

- No sentence under Order tracking; the status badge says it. The shop's own note still shows.
- The delivery code is one line.
- Shop offers go away once a shop is chosen.
- Order information: Deliver to, then the map, then payment. Only the items are on the right. This replaces the order in "ID (3).pdf".

![](order-phone-payment.jpg)

## The shop's offer screen stays
- Submit no longer closes it; the cross does. The button then says **Update** until the time is up.
- When the customer chooses this shop, the order page opens by itself.
- When the request ends another way, the same screen says how, such as "Not selected".
- Another open order that comes in meanwhile shows as a line at the top with **Open**.

| Sent, and another one came in | Not chosen |
|---|---|
| ![](offer-stays.jpg) | ![](offer-not-selected.jpg) |

No database change.
