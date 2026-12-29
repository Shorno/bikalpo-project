# Sellers page: banner and search like To-Let (2026-12-30)

Item 19 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## Now
- **Banner:** a picture with a short title, the same as on To-Let. The subtext is gone.
- **Search bar on the banner:** Location, Category, Search. Same on phone and computer.
  - **Location** finds a place or a shop's name. "Mirpur, Dhaka" works too.
  - **Category** shows only shops that sell something in it now.
- The separate shop name box and the area list are gone; Location does both.
- **Admin sets the banner:** Marketing, then Page Banners. One tab for To-Let, one for Sellers: up to 10 slides, each with a picture, a title and a link. The To-Let banner screen moved here; its old address still works. The home page can get its own tab with item 21.

## Fixed on the way
- When a buyer allowed their location, the page showed only shops within 10 km that had a map pin, or in the buyer's area. Without one it said "No shops found". Now every shop shows, the nearest first; shops without a pin come after.

## Phone

| Before | Now |
|---|---|
| ![](phone-before.png) | ![](phone-after.png) |

"Mirpur" and LPG:

![](phone-search.png)

## Computer
Before:

![](computer-before.png)

Now:

![](computer-after.png)

## Admin
![](admin.png)

## Tested
On test data: phone (390 and 320 wide) and computer; place, shop name, category, both together, clear, nothing found, page 2, location allowed and refused, and the shop owner's preview. In admin: a new Sellers title was published and showed on the page, and the To-Let banner stayed as it was. Uploading a new picture was not tested; it uses the same upload as before.
