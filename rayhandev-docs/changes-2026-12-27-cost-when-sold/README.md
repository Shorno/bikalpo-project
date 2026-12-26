# Stock is a cost when it is sold (2026-12-27)

Follows Rony's file "Finincial impact.pdf". It replaces step 4 of 25 December, where stock counted as a cost on the day it arrived. For the retailer and the wholesaler. Nothing is changed in the database.

## The rules

1. Bought stock is something the shop owns: **Inventory Asset**, at price - discount + tax + delivery in.
2. When it is sold, that amount leaves the stock and becomes **Cost of Goods Sold**.
3. Gross Profit = Net Product Sales - Cost of Goods Sold.
4. The delivery charge a customer pays is Other Income, on its own line.
5. Net Profit = Gross Profit + Other Income - Operating Expenses.
6. A returned sale takes the sale and its cost back.

The same product bought at two prices: the oldest is sold first (his Wholeseller document says FIFO).

His example is an automatic test: 7,885.70 for 4 cylinders stays in the stock, becomes a cost when they are sold, and leaves 483.50 gross profit.

## What changed

| Page | Before | Now |
|---|---|---|
| Profit & Loss | All bought stock was a cost. Delivery was part of the income | Only what was sold is a cost. The lines are in the order of his file |
| Balance Sheet | No stock | Inventory Asset |
| Financial Overview | "Stock purchases" under expenses | "Cost of goods sold" |

## This year, live data

| | Mirpur Bazar Store | Algoverse Wholesale |
|---|---|---|
| Net Product Sales | ৳75,792.25 | ৳224,478.82 |
| Cost of Goods Sold, before | ৳6,103,607.07 | ৳153,690,000.00 |
| Cost of Goods Sold, now | ৳64,655.65 | ৳182,464.00 |
| Inventory Asset, now | ৳6,038,951.42 | ৳153,507,536.00 |
| Net loss, before | -৳6,038,684.82 | -৳153,462,901.18 |
| **Net profit, now** | **৳266.60** | **৳44,634.82** |

What was bought (6,103,607.07 and 153,690,000.00) is the same amount as on the Accounts page. Every product sold has a known buying price.

| Profit & Loss before | Now |
|---|---|
| ![before](retailer-profit-loss-before.png) | ![now](retailer-profit-loss-after.png) |

| Balance Sheet before | Now |
|---|---|
| ![before](retailer-balance-sheet-before.png) | ![now](retailer-balance-sheet-after.png) |

| Phone: Profit & Loss | Balance Sheet | Overview |
|---|---|---|
| ![phone](retailer-profit-loss-phone.png) | ![phone](retailer-balance-sheet-phone.png) | ![phone](retailer-overview-phone.png) |

Wholesaler: [Profit & Loss before](wholesaler-profit-loss-before.png), [now](wholesaler-profit-loss-after.png), [phone](wholesaler-profit-loss-phone.png). [Balance Sheet before](wholesaler-balance-sheet-before.png), [now](wholesaler-balance-sheet-after.png), [phone](wholesaler-balance-sheet-phone.png). [Overview on a phone](wholesaler-overview-phone.png).

## Empty cylinders on Exchange

An empty cylinder is stock too, at its Empty Pack Price (Shorno, 27 December).

- **Sold on Exchange:** the customer's empty comes into the stock, so the sale costs that much less. Bashundhara 12 KG at Mirpur: bought for 2,800, sold for 2,135 with an empty worth 1,500 back. Cost 1,300, profit 835.
- **Bought on Exchange:** the shop gives an empty away, so the full cylinder cost its price plus that empty.
- A customer who brings no empty pays the New price, so nothing is added.
- A returned Exchange sale gives the empty back.

Rony's example buys and sells on Exchange, so its 483.50 stays the same. This is a test too.

Without the empties, Mirpur would show a loss of ৳23,933.40 and Algoverse a loss of ৳4,965.18.

### The Empty Pack page now counts the same way

The page looks as before. Only the numbers change.

| Case | Before | Now |
|---|---|---|
| Customer brought no empty and paid for it | Counted in hand and In Market, so twice in the Total | Only In Market |
| Returned Exchange sale | The seller kept the empty | It goes back to the buyer |
| Shop buys on Exchange, from a wholesaler or a supplier added by hand | Not taken off | Taken off when the full cylinders are received |
| That supplier bill is cancelled | - | The empties come back |

- An order delivered in parts is not changed. The full cylinders leave and the empties arrive together when the whole order is delivered, so the Total was right.
- A count never goes below 0. A shop can hand over empties it had before it used the app.

### Old counts to correct (live, not done yet)

`packages/api/src/scripts/fix-empty-pack-counts.ts` shows this. It saves only with `--save`. Run it after the new version is live.

| Shop | Product | Now | Correct |
|---|---|---|---|
| Algoverse Wholesale | Bashundhara 12 KG | 22 | 19 |
| Mirpur Bazar Store | Bashundhara 12 KG | 3 | 4 |
| Mirpur Bazar Store | Omera 12 KG | 5 | 4 |

The other six are right.

## Good to know

- Damaged, expired or lost stock is a cost on the day it is recorded, on its own line. His file has no rule for it. There is none in the live data.
- Goods sold before their purchase was entered get their cost once it is entered.
- The Accounts and Ledger pages still show Product Inventory as everything bought. Selling writes no cost entry there yet.
- On a supplier bill made with Exchange, type the empties given in "Empty return". Left at 0, that cylinder looks cheaper than it was.
- A POS sale does not save the Empty Pack Price, so today's price is used for it.
- VAT stays as it is (0 for now).
