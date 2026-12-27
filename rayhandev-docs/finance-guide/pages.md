# Every finance page, one by one

Part 2 of the [finance guide](README.md). Each page has a real picture, what every column means, where its numbers come from, and a real example. All numbers are from the live site on 27 December 2026.

The retailer and the wholesaler have the **same pages**. Pictures are of Mirpur Bazar Store (retailer) or Algoverse Wholesale (wholesaler).

| Finance pages | Reports | Pages where money is entered |
|---|---|---|
| 1. [Financial Overview](#1-financial-overview) | 9. [Sales Report](#9-sales-report) | 14. [Daybook](#14-daybook) |
| 2. [Transactions](#2-transactions) | 10. [Purchase Report](#10-purchase-report) | 15. [Customer's page](#15-customers-page) |
| 3. [Receivable](#3-receivable) | 11. [Accounts Payable Report](#11-accounts-payable-report) | 16. [Supplier's page](#16-suppliers-page) |
| 4. [Payable](#4-payable) | 12. [Accounts Receivable Report](#12-accounts-receivable-report) | 17. [Pages outside the menu](#17-pages-outside-the-menu) |
| 5. [Accounts](#5-accounts) | 13. [Profit & Loss Report](#13-profit--loss-report) | |
| 6. [Ledger](#6-ledger) | | |
| 7. [Profit & Loss](#7-profit--loss) | | |
| 8. [Balance Sheet](#8-balance-sheet) | | |

At the end: [how the pages agree with each other](#how-the-pages-agree-with-each-other).

**Finance or Reports?** Finance shows the state of the shop. Reports list the invoices and bills behind it, and **Export** saves the list for Excel.

---

# Finance

## 1. Financial Overview

**Answers:** how are we doing in this period?

![Financial Overview](images/retailer-overview.png)

| On the page | Meaning |
|---|---|
| Date choice | Today, Last 7 Days, This Month and so on, or your own dates. It opens on Today. |
| Total Income | Sales delivered in the period, less returns, plus delivery charge and other income |
| Total invoice | How many invoices and POS sales are in it |
| Total Expenses | Cost of goods sold + other expenses |
| Net Balance | Income − Expenses. This is the profit. Blue for a profit, red for a loss. |
| Cash Flow Trend | Income, expense and profit, drawn by day. Over 62 days it is drawn by month. |

**Example, December**

| | Mirpur | Algoverse |
|---|---|---|
| Total Income | 96,796.25 | 227,098.82 |
| Total Expenses | 95,666.65 | 182,464.00 |
| **Net Balance** | **1,129.60** | **44,634.82** |

**Good to know**
- The graph is called "Cash Flow Trend", but it shows profit, not the cash in the drawer.
- On a phone the three boxes are left out. The amounts are above the graph.

[Algoverse's overview](images/wholesaler-overview.png)

---

## 2. Transactions

**Answers:** which sales, returns and expenses were there, one by one?

![Transactions](images/retailer-transactions.png)

| Column | Meaning |
|---|---|
| ID | Invoice, POS, return or expense number |
| Title/Name | Who it was with, and whether it is a sale, a return or an expense |
| Date | The day it counts, which for an order is the delivery day |
| Payment Account | Where the money is. **"Customer Receivable" means the sale went to the customer's due.** |
| Amount | Expenses and returns are in brackets |
| Action | View opens the details |

- **All / Income / Expense** filters the list. The line under it shows how many there are and the total.
- **+** opens the Daybook to add an entry.

![Transaction details](images/transaction-details.png)

**Not in this list**
- A customer paying an old due. The sale was already listed on delivery, so it would count twice.
- Bought stock. It is not an expense until it is sold.

Both are in the Ledger.

[Algoverse's Transactions](images/wholesaler-transactions.png)

---

## 3. Receivable

**Answers:** who owes us money? (পাওনা)

![Receivable with unpaid bills open](images/receivable-unpaid-bills.png)

| On the page | Meaning |
|---|---|
| Customers owe you | The total due on **delivered** invoices |
| On invoices not delivered yet | Billed, but not owed until delivery |
| Paid ahead, or owed back for returns | Money **we** owe the customer |
| Date | The day of the oldest unpaid invoice |
| Amount | What this customer owes |
| Click a customer | Opens the unpaid bills: Bill, Paid, Still Due |
| View | Opens the customer's page, where the due is paid with **Pay** |

**Goes up** when an order is delivered. **Goes down** when the customer pays or returns goods.

**Example:** two customers owe Algoverse ৳1,08,941.07: Mirpur 85,251.07 and Rahman Trading House 23,690.

[Mirpur's Receivable](images/retailer-receivable.png): ৳29,264, one customer, 7 invoices.

---

## 4. Payable

**Answers:** whom do we owe money? (দেনা)

![Payable](images/retailer-payable.png)

| Column | Meaning |
|---|---|
| ID, Supplier Name | Wholesalers on Bikalpo, and suppliers added by hand |
| Date | The day of the oldest unpaid bill |
| Amount | What we owe this supplier |
| Pay | Opens the payment window |

**Goes up** when goods arrive. **Goes down** when we pay or send goods back.

**What Pay does:** the money leaves the chosen cash or bank account and the due goes down. If the supplier is a wholesaler on Bikalpo, its Receivable goes down at the same moment.

![Pay a supplier](images/window-pay-supplier.png)

[Algoverse's Payable](images/wholesaler-payable.png): ৳15,35,80,000 to Meghna Group.

---

## 5. Accounts

**Answers:** which "boxes" is our money recorded in, and how much is in each?

![Accounts](images/retailer-accounts.png)

It is the list from Rony's Finance.pdf. Think of each account as a labelled box.

| Type | Examples | Simple meaning |
|---|---|---|
| Asset | Cash on Hand, Bank Account, Customer Receivable, Product Inventory | What we have |
| Liability | Supplier Payable, Loans | What we owe |
| Equity | Owner Capital | The owner's money |
| Income | Product Sales, Other Income | What we earn |
| Expense | Rent, Staff Salary | What we spend |

- **Bank Account** and **Mobile Banking (MFS)** are totals. The single banks, bKash, Nagad and so on are under them.
- **View** opens that account's history (picture).
- **+ Add Account** makes a new box. Its amount is the opening balance.
- A balance can never be typed over. It only changes through an entry.

![History of Cash on Hand](images/account-history.png)

**Good to know:** Product Inventory here is everything ever bought. For the stock left today, use the Balance Sheet.

---

## 6. Ledger

**Answers:** what exactly happened in each account, line by line? (খতিয়ান)

![Ledger](images/retailer-ledger.png)

| On the page | Meaning |
|---|---|
| Account | All accounts, or only one |
| Opening Balance | What was in it before the start date |
| Transaction Type | Such as Customer Payment, Supplier Payment, Expense Payment |
| Description | The invoice, name and account |
| Amount | A minus means it went down |

**Every event is written in two places.** That is why accountants can check it.

| Event | First account | Second account |
|---|---|---|
| Customer pays 1,665 | Cash on Hand +1,665 | Customer Receivable −1,665 |
| We pay the wholesaler 5,000 | Cash on Hand −5,000 | Supplier Payable −5,000 |

**Use it when** a number elsewhere looks strange: open the account here and read where it came from.

---

## 7. Profit & Loss

**Answers:** did we earn or lose in this period? (লাভ-ক্ষতি)

![Profit & Loss](images/retailer-profit-loss.png)

| Line | Meaning | Mirpur | Algoverse |
|---|---|---|---|
| Product Sales | Goods sold, less returns | 95,733.00 | 224,807.87 |
| Less: Sales Discount | Discount given | −181.75 | −329.05 |
| **Net Product Sales** | | **95,551.25** | **224,478.82** |
| Cost of Goods Sold | What the sold goods cost us | −83,666.65 | −182,464.00 |
| **Gross Profit** | Profit on the goods only | **11,884.60** | **42,014.82** |
| Operating Expenses | Rent, salary and so on | −12,000.00 | 0 |
| Other Income | Delivery charge and other | +1,245.00 | +2,620.00 |
| **Net Profit** | **What is really left** | **1,129.60** | **44,634.82** |

**The percentages:** 12.44% means that of every ৳100 of sales, Mirpur keeps ৳12.44 after paying for the goods. After rent it keeps ৳1.17 of every ৳100 of income.

**Good to know**
- Click a line to open its account.
- Damaged or lost stock has its own line under Cost of Goods Sold.

[Algoverse's Profit & Loss](images/wholesaler-profit-loss.png)

---

## 8. Balance Sheet

**Answers:** what do we have and what do we owe, on one day?

![Balance Sheet](images/retailer-balance-sheet.png)

| Part | Line | Meaning | Mirpur | Algoverse |
|---|---|---|---|---|
| **Assets** | Cash and Bank | Cash, bank and mobile banking | 828,450.25 | 40,012,461.75 |
| | Inventory Asset | Unsold stock, at the price we paid | 6,019,940.42 | 153,507,536.00 |
| | Accounts Receivable | Customers owe us | 29,264.00 | 104,637.07 |
| | **Total Assets** | | **6,877,654.67** | **193,624,634.82** |
| **Liabilities** | Accounts Payable | We owe suppliers | 5,876,525.07 | 153,580,000.00 |
| **Equity** | Owner Capital | The owner put in | 1,000,000.00 | 40,000,000.00 |
| | Retained Earnings | Profit so far | 1,129.60 | 44,634.82 |
| | **Total Equity** | Belongs to the owner | **1,001,129.60** | **40,044,634.82** |

**The rule that must always be true:** Assets = Liabilities + Equity. For Mirpur, 5,876,525.07 + 1,001,129.60 = 6,877,654.67.

**Difference from Profit & Loss:** Profit & Loss is a *video* of a period. The Balance Sheet is a *photo* of one day. With an older end date, it shows that day.

**Report Type**
- **Accrual (Paid & Unpaid)**, the normal one, counts a sale on delivery.
- **Cash** counts only money that has been received, and leaves out dues.

[Algoverse's Balance Sheet](images/wholesaler-balance-sheet.png)

---

# Reports

The first four work the same way: choose the dates and a customer or supplier, press **Update Report**, click a row to open it, and press **Export** for Excel.

## 9. Sales Report

**Answers:** which invoices did we sell in this period?

![Sales Report](images/report-sales-retailer.png)

| Total or column | Meaning |
|---|---|
| Total Invoice | Delivered invoices and POS sales |
| Total Sales / Amount | Before discount, with the delivery charge |
| Discount | Taken off |
| Return | Value of returned goods |
| **Net** | Amount − Discount − Return |
| Date | The day of delivery |

| | Mirpur | Algoverse |
|---|---|---|
| Invoices | 26 | 22 |
| Total Sales | 96,478 | 233,356.87 |
| Discount | 181.75 | 329.05 |
| Return | 0 | 5,929 |
| **Net Sales** | **96,296.25** | **227,098.82** |

**Good to know**
- INV numbers are orders. RPOS numbers are the retailer's POS sales.
- An order that is not delivered, or was cancelled, is not listed.
- A sale typed into the Daybook has no invoice, so it is not listed.

[Algoverse's Sales Report](images/report-sales-wholesaler.png)

---

## 10. Purchase Report

**Answers:** what did we buy, and from whom?

![Purchase Report](images/report-purchase-retailer.png)

| Total or column | Meaning |
|---|---|
| Total Purchase Orders | Orders that have arrived |
| PO No. | ORD = bought from a wholesaler on Bikalpo. MP = bought from a supplier added by hand. |
| Amount, Discount, Return, **Net** | As on the Sales Report, but for what **we** bought |
| Date | The day the goods arrived |

**Example:** order ORD-261224-00086 has Amount 31,438 and Net 27,308, because 4,130 of it was returned.

| | Mirpur | Algoverse |
|---|---|---|
| Orders | 17 | 2 |
| **Net Purchase** | **6,103,607.07** | **153,690,000.00** |

**Important:** this is not an expense. It is stock coming in.

[Algoverse's Purchase Report](images/report-purchase-wholesaler.png)

---

## 11. Accounts Payable Report

**Answers:** which bills from suppliers are paid, and which are not?

![Accounts Payable Report](images/report-payable-retailer.png)

| Total or column | Meaning |
|---|---|
| Total Bills | Bills for goods that arrived |
| Outstanding | Still to pay. Same as the Payable page. |
| Paid | Already paid |
| Overdue | Past the due date |
| Due Date | Days left to pay |
| Status | Paid, Unpaid or Overdue |

**Payable page or this report?** The page has one row per *supplier*. The report has one row per *bill*, paid ones too.

| | Mirpur | Algoverse |
|---|---|---|
| Bills | 18 | 2 |
| Outstanding | 5,880,829.07 | 153,580,000 |
| Paid | 226,982 | 110,000 |

**Good to know**
- A partly paid bill says **Unpaid** here, because Rony's file has no "Partial" for bills.
- **Due Date is always "—" and Overdue is ৳0 for now.** There is no screen yet to set credit days.

[Algoverse's report](images/report-payable-wholesaler.png)

---

## 12. Accounts Receivable Report

**Answers:** which invoices have customers paid, and which not?

![Accounts Receivable Report](images/report-receivable-retailer.png)

| Total or column | Meaning |
|---|---|
| Total Customers, Total Invoices | Customers and their delivered invoices |
| Outstanding | Still to come in. Same as the Receivable page. |
| Received | Already paid |
| Overdue, Due Date | As on the Payable Report, so empty for now |
| Status | Paid, **Partial**, Unpaid or Overdue |

| | Mirpur | Algoverse |
|---|---|---|
| Customers | 1 | 2 |
| Invoices | 18 | 16 |
| Outstanding | 29,264 | 108,941.07 |
| Received | 31,433 | 102,440 |

**Example:** ORD-261224-00073 (invoice 5,901) says Partial: 3,000 paid, 2,901 due.

**Good to know:** POS sales are not listed, because they are always paid in full.

[Algoverse's report](images/report-receivable-wholesaler.png)

---

## 13. Profit & Loss Report

**Answers:** how did the profit change month by month?

![Profit & Loss Report](images/report-profit-loss-retailer.png)

| Line | Meaning | Mirpur, December | Algoverse, December |
|---|---|---|---|
| Sales | Goods sold, less discount, **before** returns | 95,551.25 | 230,407.82 |
| Others | Delivery charge and other income | 1,245 | 2,620 |
| **Total Sales** | | **96,796.25** | **233,027.82** |
| Purchase | Cost of the goods that were **sold** | 83,666.65 | 182,464 |
| **Gross Profit** | Total Sales − Purchase | **13,129.60** | **50,563.82** |
| Cost of Goods Sold | The same number as Purchase | 83,666.65 | 182,464 |
| Sales Return | Value of returned goods | 0 | 5,929 |
| Other Expenses | Rent, salary and so on | 12,000 | 0 |
| **Total Expense** | The three lines above | **95,666.65** | **188,393** |
| **Net Profit** | Total Sales − Total Expense | **1,129.60** | **44,634.82** |

**Two things that confuse people here**
1. **Purchase** is not everything bought. It is only the cost of what was sold.
2. That cost is shown twice, as in Rony's drawing, but **taken off once**.

**Why Gross Profit differs from page 7:** here it includes delivery and other income, and returns come off later. Net Profit is the same. This is the first question for Rony.

[Algoverse's report](images/report-profit-loss-wholesaler.png)

---

# Pages where money is entered

## 14. Daybook

**Where:** Daily Operation → Daybook. **For:** everything that does not come from an order, and closing the day.

![Daybook](images/retailer-daybook.png)

### Quick Entry

| Button | Use it for | What it does |
|---|---|---|
| **Sale** | A sale written by hand | Income up, cash or due up. The cost is what you type with it. |
| **POS** | Sale at the counter | Opens the POS |
| **Collect** | A customer pays a due | Opens Receivable |
| **Money In** | Other money that comes in, or the owner's money | Cash up, and the account you choose |
| **Customer Advance** | Customer pays before buying | Cash up. We owe the customer goods. |
| **Loan** | Money borrowed | Cash up, loan up. **Not income.** |
| **Create Purchase** | A purchase written by hand | Stock **value** up, cash down or supplier due up. It names no product, so the number of pieces does not change. |
| **Expense** | Rent, salary, electricity | Cash down, profit down |
| **Bill** | A cost to pay later or now | Profit down, and a due until it is paid |
| **Money Out** | Other money that goes out | Cash down, and the account you choose |
| **Supplier Advance** | We pay before the goods come | Cash down. The supplier owes us goods. |
| **Fixed Asset** | Fridge, van, computer | Cash down, assets up. **Not an expense.** |
| **Opening Stock** | Goods the shop had before starting on Bikalpo | Stock up, Owner Capital up |

| Expense | Loan |
|---|---|
| ![Expense](images/window-expense.png) | ![Loan](images/window-loan.png) |

### The boxes

| Box | Meaning |
|---|---|
| Financial Position | All money now: cash + bank + online |
| Sales, Purchase | Today, with yesterday under it |
| Validation Check | Work that is waiting, such as orders to accept |
| Day | Today's sales, collection, open bills and expenses |
| Cash Check | **System cash** is what should be in the drawer. Type what you counted, and press **Close Day**. |

### Close Day, a real example

| Day | Counted | Profit |
|---|---|---|
| 22 December | 500 too little | Down 500 |
| 23 December | 1,000 too much | Up 1,000 |
| **Together** | **500 over** | **Shown as Other Income 500** |

A day can be closed only once.

---

## 15. Customer's page

**Where:** Contacts → Customers → View. **For:** recording a customer's payment.

![Customer's page](images/customer-page.png)

- **Purchase History** lists the customer's orders with the due on each. The card icon on a row is **Pay**.
- **Payment History**, lower on the page, lists what was paid.

![Pay](images/window-customer-pay.png)

---

## 16. Supplier's page

**Where:** Contacts → Suppliers → View. The same page, but for what **we** owe.

![Supplier's page](images/supplier-page.png)

**Balance** is what is owed now, for delivered goods. It is the same number as on Payable: ৳85,251.07 for Algoverse. The customer's page works the same way and matches Receivable.

**Why do the order rows add up to more?** The list also shows orders that have an invoice but are **not delivered yet**. They can already be paid with Pay, as an advance, but they are not a due.

---

## 17. Pages outside the menu

These still open by address, but they are not part of Rony's list.

| Page | What it is |
|---|---|
| Expenses | The older expense list. Its entries do count in Profit & Loss. Mirpur's rent of 12,000 is from here. |
| Trial Balance | Shows the Ledger for now |
| Income (retailer) | Empty, "Coming Soon" |

**Payees** (in the retailer's menu under Contacts & Locations) is only a list of names, such as the landlord, to choose in the Expense window. It has no amounts.

---

# How the pages agree with each other

If the client asks "how do I know it is right?", show him this.

| Check | Mirpur | Algoverse |
|---|---|---|
| Overview **Net Balance** = Profit & Loss **Net Profit** = report **Net Profit** = Balance Sheet **Retained Earnings** | 1,129.60 | 44,634.82 |
| Receivable page = Receivable Report **Outstanding** = **Due** on the customers' pages, added up | 29,264 | 108,941.07 |
| Payable page = Payable Report **Outstanding** | 5,880,829.07 | 153,580,000 |
| Purchase Report **Net** − **Cost of Goods Sold** = Balance Sheet **Inventory Asset** | 6,103,607.07 − 83,666.65 = 6,019,940.42 | 153,690,000 − 182,464 = 153,507,536 |
| Sales Report **Net** + cash over at Close Day = Overview **Total Income** | 96,296.25 + 500 = 96,796.25 | 227,098.82 + 0 = 227,098.82 |
| Daybook **Financial Position** = Balance Sheet **Cash and Bank** | 828,450.25 | 40,012,461.75 |

**One difference that is correct:** Mirpur's Payable page is 4,304 higher than its Balance Sheet, and Algoverse's Receivable page is 4,304 higher than its Balance Sheet. It is the money Algoverse owes *back* to Mirpur. The Balance Sheet takes it off.
