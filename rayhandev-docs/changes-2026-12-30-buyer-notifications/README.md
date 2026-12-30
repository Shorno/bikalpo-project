# Notification bell for buyers

Asked by the user on 2026-12-30. Built and tested on the local site. Contains a database change (one new table).

## What the buyer gets

- A bell in the header of every buyer page, next to the cart, after signing in. Guests don't see it.
- The number on the bell is how many are unread. It changes by itself, about half a second after something happens.
- Tapping the bell opens the list, newest first, up to 30. New ones are bold. Closing the list marks them read, on every device.
- Tapping a line opens that order.

## What it tells the buyer

| When | Text |
|---|---|
| The buyer places an order | Order ORD-… is placed |
| The shop accepts | Mirpur Bazar Store accepted ORD-… |
| The shop accepts with smaller quantities | Mirpur Bazar Store accepted ORD-… with changes |
| The shop rejects | Mirpur Bazar Store rejected ORD-… |
| Ready to collect | ORD-… is ready for pickup at Mirpur Bazar Store |
| The delivery man leaves | ORD-… is out for delivery |
| Delivered | ORD-… is delivered |
| Cancelled | ORD-… is cancelled |
| Returned | ORD-… is returned |
| Open order sent | Open order ORD-… is sent to nearby shops |
| A shop sends an offer | Mirpur Bazar Store sent an offer for ORD-… |
| No shop answers | No shop sent an offer for ORD-… |
| The buyer chooses too late | Time to choose an offer for ORD-… ran out |

Nothing about payments, as Rony wants no payment information on the buyer's side.
Orders from before this change don't get notifications.

## How it works

1. The database writes the notification itself when an order changes (migration `0002_buyer_notification.sql`). About 60 places in the code change orders, so this way none is forgotten.
2. The database tells the API, and the API tells the buyer's open pages over the live connection (Socket.IO) that open orders already use. No new service.
3. The page asks for the list again. If the connection is lost it also asks every minute.

To add a new notification: a line in a new migration, the type in `packages/db/src/schema/buyer-notification.ts`, and its text and icon in `apps/web/lib/buyer-notifications.ts` and `buyer-notification-bell.tsx`.

## Pictures

| Before | After |
|---|---|
| ![Phone before](phone-before.png) | ![Phone after](phone-count.png) |

| Phone, list open | Computer, list open |
|---|---|
| ![Phone list](phone-list.png) | ![Computer list](computer-list.png) |
