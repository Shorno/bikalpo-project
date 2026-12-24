# Step 3: discount, delivery income and Cash Over & Short (2026-12-24)

From Rony's `Finance.pdf`, parts 7 and 8 (B3 and B4 in [the check](../finance-pdf-check-2026-12-24.md)). For the retailer and the wholesaler. The payment, POS and Close Day windows did not change.

## 1. A sale is recorded in its parts

A real POS sale, RPOS-00000006 (Bashundhara 12 KG, 5% off, home delivery):

| Account | Amount |
|---|---|
| Product Sales | ৳3,635.00 |
| Other Income (Delivery) | ৳60.00 |
| Sales Discount | −৳181.75 |
| **Cash received** | **৳3,513.25** |

Before, the whole ৳3,513.25 was on Product Sales. The same goes for delivered online orders. An invoice's Other Charge goes to Other Income. A return still comes off Product Sales, and a voided POS sale takes every part back.

| Before | After |
|---|---|
| ![before](profit-loss-before.png) | ![after](profit-loss-after.png) |

The "after" picture also has the new test sale and the ৳500 cash over below.

## 2. Cash Over & Short follows his running total

His own example, entered as two closed days: 22 Dec ৳500 short, 23 Dec ৳1,000 over. The total is +৳500, so Profit & Loss and Financial Overview show it as Other Income. A minus total shows as an expense, Cash Over & Short.

The total covers the dates of the report. The Ledger uses his signs: minus is short, plus is over.

![history](cash-over-short-history.png)

## 3. Profit & Loss on a phone

The amounts were off the screen, before this step too. They show now.

| Before | After |
|---|---|
| ![before](profit-loss-phone-before.png) | ![after](profit-loss-phone-after.png) |

## Good to know

- Sales recorded before this change stay as they are in Accounts and the Ledger: one amount, delivery inside. Profit & Loss splits online orders of any date, because it reads the invoices. Total income is the same on all pages.
- Test data kept in the local database: offer "LPG 5% off (test)" on Bashundhara 12 KG for both test shops (until 31 Jan 2027), POS sales RPOS-00000006 and INV-20261224-000005, and the two closed days of Mirpur Bazar Store.
- Checked: total income before the test entries was ৳45,510.00 (retailer) and ৳211,523.37 (wholesaler). After them it rose by exactly the new entries, and both balance sheets still balance.
- No database migration. Release the API with the web.
