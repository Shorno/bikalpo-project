# Daybook, bell and phone bar: before and after (22 December 2026)

Items 24, 25 and 26 of [client-review-2026-12-21.md](../client-review-2026-12-21.md), built from `Daybook.pdf`.

**W** = wholesaler portal, **R** = retailer portal. Both get the same page.

- Retailer: http://shop.bikalpo.localhost:3101/dashboard/daybook
- Wholesaler: http://warehouse.bikalpo.localhost:3101/dashboard/daybook

The new Close Day table (migration `0123_day_close.sql`) was added to the live database on 22 December 2026.

## 1. The Daybook page

- **Before:** mostly fixed demo numbers, plus entries kept only in the browser.
- **After:** the order of `Daybook.pdf`, with today's real numbers.

| | Before | After |
|---|---|---|
| R phone | ![](images/r-daybook-phone-before.jpg) | ![](images/r-daybook-phone-after.jpg) |
| W phone | ![](images/w-daybook-phone-before.jpg) | ![](images/w-daybook-phone-after.jpg) |
| R desktop | ![](images/r-daybook-before.jpg) | ![](images/r-daybook-after.jpg) |
| W desktop | ![](images/w-daybook-before.jpg) | ![](images/w-daybook-after.jpg) |

In the tall phone pictures the bottom bar is drawn over the middle of the page. On a real phone it stays at the bottom of the screen.

**Second version, same day.** The first version was all white boxes with grey icons and looked boring. The order is still the PDF's, but now:

- Colour means something: **green** is money in, **black** is money out, **blue** is your money and actions, **amber** is waiting or unpaid.
- Quick Entry is grouped into money in, money out, and stock and estimate, with solid icons.
- Financial Position is the one blue block, with a bar for cash, bank and online.
- Sales and Purchase show yesterday's total under today's.
- Day has a bar per figure, and Validation Check has a tick or a warning per line.

A busy day looks like this. **The transactions and the sales, collection, bill and expense amounts in these two pictures are sample values** put in only for the picture. Nothing was saved.

| Phone | Desktop |
|---|---|
| ![](images/w-daybook-phone-busy-day.jpg) | ![](images/w-daybook-busy-day.jpg) |

What each part shows:

| Part | Meaning |
|---|---|
| Staff count | Active staff accounts. There is no attendance, so it is not "present today" |
| Order | Orders received today, with their total |
| Financial Position | Money in cash, bank and online accounts now |
| Sales, Purchase | Today's totals, with yesterday's below |
| Notification | What other people did: new order, payment, cancel, invoice, return. Last 30 days, newest first |
| Transaction | Every money entry of today: sale, payment, expense, bill, loan, money in and out |
| Stock Alert | Same lists as the Low Stock and Expired Products pages |
| Validation Check | Work still waiting. It warns, it does not stop Close Day |
| Open Bill | Bills dated today that are not paid yet |
| Collection | Money received from customers today |
| System cash | Cash on Hand in the books |

## 2. Close Day

Type the counted cash, see the difference, then confirm. A shortage or extra is saved under **Other Expenses → Discrepancy**, as in the PDF, and Cash on Hand becomes the counted amount. A day can be closed once.

![](images/r-close-day-phone-after.jpg)

Close Day was not confirmed here, so nothing was saved.

## 3. Bell on every page

- **Before:** the header was empty.
- **After:** a bell with the number of new notifications. A tap opens the list, and a line opens its order, return or estimate. "New" is remembered per device.

| Before | After | Opened |
|---|---|---|
| ![](images/r-header-before.jpg) | ![](images/r-header-after.jpg) | ![](images/r-bell-after.jpg) |

## 4. Phone bar

Home, + (opens POS) and Menu, on every page of both portals. Phone only.

| | Before | After | Opened |
|---|---|---|---|
| R | ![](images/r-header-phone-before.jpg) | ![](images/r-header-phone-after.jpg) | ![](images/r-menu-phone-after.jpg) |
| W | ![](images/w-header-phone-before.jpg) | ![](images/w-header-phone-after.jpg) | ![](images/w-bell-phone-after.jpg) |

## Checked

- Wholesaler sales of 21 December match a separate count in the database: ৳25,902.
- All 11 Quick Entry windows open and close (retailer, phone).
- Close Day in a temporary test database: a ৳50 shortage, a ৳20 extra, an exact match, closing twice (refused), and cash changing while counting (refused).

## Not tested

- A real Close Day, and real saves from the Quick Entry windows.
- The page as a staff member with limited permissions.

## Left out

- **EN/BN button:** the system has no translation yet (item 27), so the button would do nothing.
- **Full notifications page:** Rony said later.
