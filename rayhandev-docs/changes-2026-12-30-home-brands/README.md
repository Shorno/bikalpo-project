# Home page brand strip (2026-12-30)

Item 21, part 3 of [client-review-2026-12-27.md](../client-review-2026-12-27.md). No database change.

## Now
- One line of brand names, no logos, in the same boxes as the categories. It moves by itself when the names do not all fit and stops when a buyer touches it.
- Only active brands with a product to buy, so a tap never opens an empty page.
- Order: the number in Edit Brand > Display order, 1 first. Brands without a number come last, by name.

## Gone
The large "Browse brands" block. It also listed brands without products and brands that were switched off.

On a phone the block was about 990 high with 13 brands. The line is 137, however many brands there are.

## With the brands we have

| Before | Now |
|---|---|
| ![](phone-before.png) | ![](phone-after.png) |

Computer before:

![](computer-before.png)

Computer now:

![](computer-after.png)

## With 26 brands
**Temporary test brands**, only to see a full line. They are deleted again.

![](phone-many.png)

![](computer-many.png)

## Tested
On the local copy: 13 brands became the 2 that have products; a tap on Bashundhara opened its product. With 26 brands: the one numbered 1 came first, a switched-off brand did not show, and the line moved. Four screen sizes. All automatic tests pass.
