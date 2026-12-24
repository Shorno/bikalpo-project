# Step 4: stock is a cost when it is bought (2026-12-25)

Decided by Shorno on 25 December: bought stock counts as a cost on the day it arrives, not the day it is sold. It can change later. For the retailer and the wholesaler.

Rony's CONSUMER document draws it the same way: a "Product Purchase" line under Cost of Goods Sold, and a Balance Sheet without an Inventory section.

## What changed

| Page | Before | Now |
|---|---|---|
| Profit & Loss | No cost for bought stock | "Product Purchase" under Cost of Goods Sold |
| Balance Sheet | Bought stock was shown as something you own | Not shown, because it is already counted as a cost |
| Financial Overview | Counted stock on the day of buying | The same, and Daybook > Create Purchase counts too |

The cost is delivered wholesaler orders, plus stock received from your own suppliers, plus Daybook purchases, less goods sent back.

## The three pages now agree

This year, before the test purchase below:

| | Mirpur Bazar Store | Algoverse Wholesale |
|---|---|---|
| Total income | ৳49,523.25 | ৳214,970.12 |
| Product Purchase | ৳6,088,978.37 | ৳153,690,000.00 |
| Other expenses | ৳12,000.00 | ৳0.00 |
| **Net loss** | **−৳6,051,455.12** | **−৳153,475,029.88** |

The losses are this big because the test shops bought a lot of stock and sold only a little.

| Profit & Loss before | After |
|---|---|
| ![before](profit-loss-before.png) | ![after](profit-loss-after.png) |

| Balance Sheet before | After |
|---|---|
| ![before](balance-sheet-before.png) | ![after](balance-sheet-after.png) |

## Balance Sheet on a phone

The amounts were off the screen, before this step too. They show now.

| Before | After |
|---|---|
| ![before](balance-sheet-phone-before.png) | ![after](balance-sheet-phone-after.png) |

## Good to know

- Accounts and the Ledger did not change: purchases are still listed under Product Inventory there. Only the reports count them as a cost, so going over to "when sold" later needs no correction of old entries.
- The cost typed with a Daybook sale is no longer a cost in Profit & Loss, because the goods were counted when they were bought.
- Balance Sheet > Report Type > Cash also counts stock when it is bought, paid or not.
- Quick Purchase and Record supplier bill still write nothing in the Ledger (found in step 1).
- Both statements now use Bangladesh days, as the Financial Overview does.
- Test data kept: a Daybook purchase of ৳1,250 (BM LPG Cylinder 12 KG, cash) at Mirpur Bazar Store. Cash went down and the cost went up by ৳1,250. It is in the "after" pictures.
- No database migration.
