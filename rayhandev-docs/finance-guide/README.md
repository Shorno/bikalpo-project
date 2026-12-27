# How finance works in Bikalpo

A simple guide for the client meeting. Part 2, [pages.md](pages.md), explains every finance and report page one by one. All numbers are real, from the live site on 27 December 2026. The two shops used are **Algoverse Wholesale** (wholesaler) and **Mirpur Bazar Store** (retailer).

1. [The whole idea in one minute](#1-the-whole-idea-in-one-minute)
2. [The words](#2-the-words)
3. [The wholesaler buys from a supplier](#3-the-wholesaler-buys-from-a-supplier)
4. [The retailer buys from the wholesaler](#4-the-retailer-buys-from-the-wholesaler)
5. [The consumer buys from the retailer](#5-the-consumer-buys-from-the-retailer)
6. [Returns](#6-returns)
7. [Rent, owner's money and loans](#7-rent-owners-money-and-loans)
8. [What each finance page shows](#8-what-each-finance-page-shows)
9. [One table for everything](#9-one-table-for-everything)
10. [For the meeting](#10-for-the-meeting)

---

## 1. The whole idea in one minute

```
Supplier  →  Wholesaler  →  Retailer  →  Consumer      goods go this way
Supplier  ←  Wholesaler  ←  Retailer  ←  Consumer      money goes this way
```

- The **wholesaler** (also called the warehouse) and the **retailer** (the shop) each have their own finance pages. The two never mix.
- The **consumer has no finance pages**, only My Orders.
- One delivery changes **both** shops' books: a sale for the seller, a purchase for the buyer.

**Three rules explain almost everything:**

| Rule | Meaning |
|---|---|
| **1. Delivery counts, not the order** | Placing, accepting or invoicing an order changes nothing in finance. On delivery it becomes a sale. |
| **2. Being paid is not profit** | The profit is counted on delivery, even if the customer has not paid. When they pay later, their due becomes cash. The profit stays the same. |
| **3. Buying stock is not a loss** | Bought goods are something the shop owns. They become a cost only when they are sold. |

---

## 2. The words

| Word on the page | Simple meaning | Bangla |
|---|---|---|
| **Income / Sales** | What we sold | বিক্রি |
| **Cost of Goods Sold** | What *we* paid for the goods we sold | বিক্রীত পণ্যের কেনা দাম |
| **Gross Profit** | Sales − what those goods cost us | মোট লাভ |
| **Operating Expenses** | Costs of running the shop, such as rent and salary | দোকানের খরচ |
| **Other Income** | Income that is not from the goods, such as the delivery charge | অন্যান্য আয় |
| **Net Profit** | What is really left: Gross Profit + Other Income − Expenses | আসল লাভ |
| **Receivable** | What customers owe **us** | পাওনা |
| **Payable** | What **we** owe suppliers | দেনা |
| **Inventory Asset** | The value of unsold goods, at the price we paid | মজুদ মাল |
| **Asset** | Everything the shop has: cash, stock and money owed to it | সম্পদ |
| **Liability** | Everything the shop must pay to others | দায় |
| **Owner Capital** | Money the owner put into the shop | মূলধন |
| **Equity** | What really belongs to the owner: Assets − Liabilities | মালিকের অংশ |
| **Ledger** | The full notebook: every entry in every account | খতিয়ান |

> Receivable and Payable are the **বাকি খাতা**. Receivable is the page of people who owe us. Payable is the page of people we owe.

---

## 3. The wholesaler buys from a supplier

Example: Algoverse buys cylinders from Meghna Group, a supplier added by hand.

| What happens | Stock | Payable (we owe) | Cash or bank | Profit |
|---|---|---|---|---|
| Goods received | **up** | **up** | – | no change |
| Supplier is paid | – | **down** | **down** | no change |

Buying never changes the profit. A retailer can add its own suppliers too, and it works the same way.

![Wholesaler's Payable page](images/wholesaler-payable.png)

---

## 4. The retailer buys from the wholesaler

This is **one order with two sides**: a sale for the wholesaler and a purchase for the retailer.

### A real order, step by step

Order **ORD-261224-00086**: Mirpur buys 10 Bashundhara 12 KG cylinders and 12 gas regulators from Algoverse. Goods ৳31,018 + delivery ৳420 = **৳31,438**.

| Step | Algoverse (sells) | Mirpur (buys) |
|---|---|---|
| Order placed, accepted, invoiced | Nothing | Nothing |
| Mirpur pays ৳5,000 before delivery | Cash +5,000 | Cash −5,000 |
| **Delivered** | Sales +31,018<br>Delivery income +420<br>Stock −20,944, which becomes the cost<br>Mirpur owes +31,438 | Stock +31,438<br>Owes Algoverse +31,438 |
| Mirpur pays ৳3,000 | Bank +3,000, Mirpur owes less | Cash −3,000, owes less |
| Mirpur pays the rest, ৳23,438 | Cash +23,438 | Cash −23,438 |
| Mirpur returns 2 cylinders, ৳4,130 | Sales −4,130<br>2 cylinders back in stock, so cost −2,300<br>Owes Mirpur 4,130 | Stock −4,130<br>Algoverse owes it 4,130 |

**What Algoverse earned on this order**

| | |
|---|---|
| Goods sold, after the return (31,018 − 4,130) | ৳26,888 |
| What those goods cost Algoverse (20,944 − 2,300) | −৳18,644 |
| **Gross Profit** | **৳8,244** |
| Delivery charge | +৳420 |
| **Profit** | **৳8,664** |

**What Mirpur earned: nothing yet.** It only changed cash into stock. Its profit comes when it sells the cylinders to consumers.

![The order on the wholesaler's side](images/example-order-wholesaler.png)

[The same order on the retailer's side](images/example-order-retailer.png)

### Both shops always show the same due

Mirpur's Payable says it owes Algoverse **৳85,251.07**. Algoverse's Receivable says Mirpur owes **৳85,251.07**.

| Mirpur's Payable | Algoverse's Receivable |
|---|---|
| ![Retailer's Payable](images/retailer-payable.png) | ![Wholesaler's Receivable](images/wholesaler-receivable.png) |

Either side can record a payment, and it changes both shops' books at once:
- the retailer, with **Pay** on its Payable page (picture), or
- the wholesaler, with **Pay** on the customer's page.

![Pay a supplier](images/window-pay-supplier.png)

---

## 5. The consumer buys from the retailer

Only the retailer's books change. There are two ways to sell.

| | Online order | POS (sale at the counter) |
|---|---|---|
| Counts as a sale | On delivery (Order Complete, pickup, or the delivery man) | At once |
| Paid | Now or later, so there can be a due | Always in full |
| Receivable | Goes up until the customer pays | Never changes |

**Step 1.** The shop presses **Order Complete**. The sale is recorded, and the amount stays due.

![Order Complete](images/window-order-complete.png)

**Step 2.** The customer pays. The shop records it at **Contacts → Customers → View → Pay**. The due goes down, the cash goes up, and the profit does not change.

![Customer pays](images/window-customer-pay.png)

### Example A: a cylinder on Exchange

LPG has something special: **the empty cylinder has a value too.** For a 12 KG cylinder it is ৳1,500.

Mirpur bought two full 12 KG cylinders for ৳2,800 each, one Bashundhara and one Omera. It sold them in two ways:

| | Customer gives an empty<br>(Bashundhara, ORD-261224-00092) | Customer has no empty<br>(Omera, ORD-261224-00089) |
|---|---|---|
| Customer pays for the cylinder | ৳2,135 | ৳3,635 |
| Full cylinder cost the shop | ৳2,800 | ৳2,800 |
| Empty that came into the stock | −৳1,500 | – |
| **Real cost** | **৳1,300** | **৳2,800** |
| **Gross Profit** | **৳835** | **৳835** |
| Delivery charge | +৳30 | +৳30 |
| **Profit** | **৳865** | **৳865** |

The profit is the same both ways. Selling at 2,135 looks like a loss against 2,800, but the shop also got an empty worth 1,500.

### Example B: profit without full payment

Order **ORD-261224-00073**, one TotalGaz 33 KG cylinder on Exchange, ৳5,901 with delivery:

| | |
|---|---|
| Sale, with ৳30 delivery | ৳5,901 |
| Cost (8,878 for the full cylinder − 3,200 for the empty) | ৳5,678 |
| **Profit** | **৳223** |
| Customer paid so far | ৳3,000 |
| **Still due (Receivable)** | **৳2,901** |

The profit of ৳223 is already counted, although ৳2,901 has not come in yet. This is why a shop can show a profit and still be short of cash.

![Retailer's Receivable](images/retailer-receivable.png)

---

## 6. Returns

A return goes backwards through the sale:

| | Seller | Buyer |
|---|---|---|
| Sale | Down | – |
| Cost of Goods Sold | Down, if the goods go back into stock | – |
| Stock | Up, if the goods go back into stock | Down (a retailer's books) |
| Due | Down first | Down first |

If the buyer had already paid, the seller now owes money back. **Giving that money back is entered by hand.**

| Who returns | How |
|---|---|
| Retailer → wholesaler | The retailer creates the return. The wholesaler accepts, collects and settles it. |
| Consumer → retailer | It starts in the delivery man's app, and the admin approves it. It lowers the retailer's sale, cost and the customer's due (new since 27 December). |

An order cancelled **before** delivery changes nothing in finance, because it was never a sale.

---

## 7. Rent, owner's money and loans

These are typed in by the shop, mostly from **Daily Operation → Daybook**.

| Entry | Cash | Profit | What else changes |
|---|---|---|---|
| Expense (rent, salary, electricity) | Down | **Down** | – |
| Owner puts money in | Up | No change | Owner Capital up |
| Loan taken | Up | No change | Loan (what we owe) up |
| Advance to a supplier | Down | No change | Supplier Advance up |
| Advance from a customer | Up | No change | We owe the customer goods |
| Buying a fridge or a van (Fixed Asset) | Down | No change | Fixed Assets up |
| Close Day, cash is short or over | Corrected | Down or up | Cash Over & Short |

A loan or the owner's own money is **not income**. That is a common mistake.

![Daybook](images/retailer-daybook.png)

---

## 8. What each finance page shows

Both shops have the same pages. **Every page is explained in [pages.md](pages.md)**, with its picture, columns, rules and a real example.

| Page | The question it answers |
|---|---|
| [Financial Overview](pages.md#1-financial-overview) | How are we doing: today, this month, this year? |
| [Transactions](pages.md#2-transactions) | Which sales, returns and expenses were there, one by one? |
| [Receivable](pages.md#3-receivable) | Who owes us? |
| [Payable](pages.md#4-payable) | Whom do we owe? |
| [Accounts](pages.md#5-accounts) | How much is in each account: cash, bank, bKash and so on? |
| [Ledger](pages.md#6-ledger) | What exactly happened in each account? |
| [Profit & Loss](pages.md#7-profit--loss) | Did we earn or lose in this period? |
| [Balance Sheet](pages.md#8-balance-sheet) | What do we have, and what do we owe, on this day? |
| [Sales Report](pages.md#9-sales-report) | Which invoices did we sell? |
| [Purchase Report](pages.md#10-purchase-report) | What did we buy, and from whom? |
| [Accounts Payable Report](pages.md#11-accounts-payable-report) | Which supplier bills are paid, and which not? |
| [Accounts Receivable Report](pages.md#12-accounts-receivable-report) | Which customer invoices are paid, and which not? |
| [Profit & Loss Report](pages.md#13-profit--loss-report) | How does the profit change month by month? |
| [Daybook](pages.md#14-daybook) | Where do I enter rent, loans and other money, and close the day? |

### Profit & Loss in short

| | Mirpur | Algoverse |
|---|---|---|
| Net Product Sales | 95,551.25 | 224,478.82 |
| − Cost of Goods Sold | 83,666.65 | 182,464.00 |
| **= Gross Profit** | **11,884.60** | **42,014.82** |
| − Expenses (Mirpur's rent) | 12,000.00 | 0 |
| + Other Income (delivery and other) | 1,245.00 | 2,620.00 |
| **= Net Profit** | **1,129.60** | **44,634.82** |

Mirpur earned ৳11,884.60 on its goods, but one month of rent took almost all of it.

### Balance Sheet in short

**What we have − what we owe = what belongs to the owner.** For Mirpur: 6,877,654.67 − 5,876,525.07 = **1,001,129.60**. The owner put in 1,000,000 and the shop earned 1,129.60, which is exactly the same.

---

## 9. One table for everything

↑ goes up, ↓ goes down, – no change

| What happens | Stock | Customers owe us | We owe suppliers | Cash / bank | Profit |
|---|:-:|:-:|:-:|:-:|:-:|
| Order placed, accepted or invoiced | – | – | – | – | – |
| We receive goods from a supplier or wholesaler | ↑ | – | ↑ | – | – |
| We pay a supplier or wholesaler | – | – | ↓ | ↓ | – |
| We deliver an order | ↓ | ↑ | – | – | ↑ * |
| A customer pays a due | – | ↓ | – | ↑ | – |
| POS sale | ↓ | – | – | ↑ | ↑ * |
| A customer returns goods | ↑ | ↓ | – | – | ↓ |
| We return goods to the wholesaler | ↓ | – | ↓ | – | – ** |
| We pay rent, salary and so on | – | – | – | ↓ | ↓ |
| The owner puts money in | – | – | – | ↑ | – |
| Goods damaged or lost | ↓ | – | – | – | ↓ |

\* The profit goes up by the sale less the cost of the goods. Sold below cost, it goes down.
\*\* The delivery paid for returned goods is a small cost.

---

## 10. For the meeting

### If Rony asks

| Question | Short answer |
|---|---|
| When does an order reach finance? | On delivery, by itself. Nobody types it in. |
| Does a consumer order reach the retailer's finance? | Yes: sale, cost, due and profit. |
| Does it change the wholesaler's finance? | No. The wholesaler already had its sale when it delivered to the retailer. |
| Is bought stock an expense? | No, it is Inventory Asset until it is sold. This follows his "Finincial impact" file. |
| The same product was bought at two prices. Which cost is used? | The oldest is sold first (FIFO), as in his Wholeseller document. |
| Where does the delivery charge go? | To Other Income, not to the product profit. |
| And a discount? | It is taken off the sales on its own line. |
| Is VAT included? | Not yet, it is 0 for now. |

### What is not there yet

Better to say these yourself than to have him find them:

1. **Loan page.** It is drawn in his CONSUMER document, but not built. A loan can be entered in the Daybook.
2. **Consumer return.** Only the delivery man's app can start one, and only for orders he delivered.
3. **Paying money back** after a return is entered by hand.
4. **bKash or Nagad** cannot be chosen in the customer's Pay window, only Cash and Bank.
5. **Accounts and Ledger** show Product Inventory as everything ever bought. The Balance Sheet shows the correct unsold stock.
6. **Transactions** does not list bought stock. It is in the Purchase Report.
7. **Due Date and Overdue** are empty in the Payable and Receivable reports, because there is no screen to set credit days.

### Questions to ask Rony

1. **Gross Profit:** his papers draw it in two ways, so two pages differ. For Mirpur, Finance → Profit & Loss says 11,884.60 and the monthly report says 13,129.60, because that one also counts the delivery charge and other income (and takes returns off lower down). Net Profit is the same. Which one does he want?
2. **Consumer return:** who may start it? We suggest the shop itself, on its Sales Return page.
3. **Overdue:** after how many days is a due late, and where does the seller set those days?
4. **"Adjust" on a wholesaler's return:** what should this box do? Today it is taken off the refund. One real return of ৳2,065 was settled with a refund of ৳0, most likely because of this box.
5. **Damaged stock:** we count it as a cost on the day it is recorded. Is that right?
6. **Loan page:** from which menu should it open?
