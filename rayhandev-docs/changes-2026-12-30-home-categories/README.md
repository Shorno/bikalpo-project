# Home page categories and product rows (2026-12-30)

Item 21, part 2 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## Now
- **Category strip:** one line. When the boxes do not all fit, it moves on by itself. It waits while the mouse is on it and stops when a buyer touches or scrolls it.
- **A block for each category:** its name, See All, and its newest products. 2 rows of 5 on a computer, 2 rows of 2 on a phone. A category without products does not show.
- **Order:** the categories a signed-in buyer has in most of their orders come first (cancelled orders do not count), then the admin's order. A guest sees the admin's order.
- **Admin:** Categories > a category > Edit has a "Home page order" box. 1 shows first; empty shows last. There was no place to set this before.

## Changed after the first version: names only
The category boxes show only the name. The first version had a place for a picture, but a category has no picture in the admin, so buyers saw only a letter. The pictures further down still show those older boxes. (Temporary test products again.)

![](phone-names-only.png)

![](computer-names-only.png)

## Gone
The "Recently added" block.

## Not built
Rony's drawing also counts the categories a buyer visits. Visits are not recorded today, so only orders count.

## With the products we have

| Before | Now |
|---|---|
| ![](phone-before.png) | ![](phone-after.png) |

Computer before:

![](computer-before.png)

Computer now:

![](computer-after.png)

## With more products
These are **temporary test products** with one borrowed picture, only to see full rows. They are deleted again.

![](phone-test-products.png)

![](computer-test-products.png)

## Admin
![](admin.png)

## Tested
With 25 temporary products in 8 categories on the local copy: a buyer with old LPG orders saw LPG first; a guest saw the category the admin numbered 1 first; 10 cards on a computer and 4 on a phone; the strip moving, returning to the start and stopping on touch; See All. Four screen sizes. All automatic tests pass.
