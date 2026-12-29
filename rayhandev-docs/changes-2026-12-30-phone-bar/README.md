# Phone bottom bar and the menu (2026-12-30)

Item 21, part 4 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## Bottom bar, phones only
Stays at the bottom while the buyer scrolls.
- **Home** opens the home page.
- **+** opens a search window with product name and category. Rony's drawing says "search or cart"; the cart is already in the header.
- **Profile** opens the buyer's account. A signed-out buyer signs in first. The round profile button left the phone header, as in the drawing.

It shows on the public pages, a seller's store and the buyer's account pages. It does not show on checkout, which has its own order button there; the header keeps the profile button on that page.

## The menu button
- On normal pages it opens the categories that have products. Before, it repeated Products, Sellers and To-Let.
- On the account pages it opens the account menu, Log out included. The separate "Account menu" button on the page is gone.
- It is on a computer too. On the account pages of a computer it does not show, because the account menu is already beside the page.

## Also fixed
Searching again from the + while on the Products page now updates the words in that page's search box.

## Pictures

| Before | Now |
|---|---|
| ![](phone-before.png) | ![](phone-after.png) |

| Home | + | Menu |
|---|---|---|
| ![](phone-home.png) | ![](phone-search.png) | ![](phone-menu.png) |

| Account | Menu on the account pages |
|---|---|
| ![](phone-account.png) | ![](phone-account-menu.png) |

Computer:

![](computer-menu.png)

## Tested
As a buyer: the bar on the home page, a store and the account; searching twice; a category and an account link from the menu; checkout without the bar. A signed-out buyer's Profile link opens the sign-in. The retailer's own account menu still opens. Phone 390 and 320, tablet and computer.
