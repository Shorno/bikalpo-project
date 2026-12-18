# Walkthrough: changes from the 2026-12-18 client meeting

This guide walks through every change built from Rony's 2026-12-18 meeting, step by step, the way a user clicks through it. Every step was done for real on 2026-12-18 in the browser (local dev site, shared test database), and each screenshot is the actual screen at that moment.

**Accounts used**

| Role | Account | Where |
|---|---|---|
| Wholesaler | Algoverse | `warehouse.bikalpo.localhost:3001/dashboard` |
| Retailer | Shorno XYZ (owner Shorno Shop) | `shop.bikalpo.localhost:3001/dashboard` |
| Consumer | Mrs Rahima | `bikalpo.localhost:3001` (store `shorno-xyz-r5yo`) |

All the records created here are labelled as tests ("Walkthrough test …"). They are listed in [Test data created](#test-data-created).

**Meeting items covered**

| # | Change | Section |
|---|---|---|
| 6, 8, 9, 13 | Invoicing list opens on All; charges editable; "Delivery Mode" title; finished orders faded | [1](#1-wholesaler-invoicing) |
| 10, 11, 12 | Several open invoices per order; no OTP after delivery; item counts | [1](#1-wholesaler-invoicing), [7](#7-retailer-purchase-side-returns-po-page-estimate) |
| 18–21 | Returns: owner Order Complete / Order Cancel without a delivery man; Returns pages | [2](#2-order-complete-and-order-cancel-by-the-owner), [3](#3-sales-management--returns), [7](#7-retailer-purchase-side-returns-po-page-estimate), [10](#10-retailer-dispatch-order-complete--order-cancel) |
| 14–17 | Sales page: no stat blocks, Type filter, 5 columns, full-screen detail | [4](#4-sales-page) |
| 1 | Customer Pay (wholesaler and retailer) | [5](#5-customer-pay-wholesaler), [8](#8-retailer-customer-pay) |
| 4 | Estimate Reference = the supplier's salesman | [6](#6-estimate-reference) |
| 22 | Consumer checkout total follows the cart | [9](#9-consumer-checkout-item-22) |
| Rule | Every new list has at most 5 columns | Returns and Invoicing lists below |

---

## 1. Wholesaler: Invoicing

**Where:** Wholesaler → Supply Management → **Invoicing**

### 1.1 The list

- It now opens on **All** (it used to open on Ready).
- It has 5 columns: Order ID, Customer, Items, Amount, Invoice.
- **Items** shows "left to invoice / ordered", e.g. `1 / 3`.
- Finished orders (nothing left to invoice) are **faded**.
- The Invoice column shows **Partial** or **Full**.

![Invoicing list](images/01-invoicing-list.jpg)

### 1.2 Make an invoice for part of an order

Order **ORD-261217-00002** has 3 cylinders. Clicking it opens the order's Invoicing page.

1. The section title is now **Delivery Mode**. It offers 3 options: Internal Delivery, Self Pickup, and the third mode.
2. Delivery and other charges can be typed in.

![Order invoicing page](images/02-invoicing-order-page.jpg)

3. Choose **Internal Delivery**, set qty **1** and a **৳50** delivery charge. Grand Total becomes **৳1,600**.

![Internal delivery, qty 1, ৳50 charge](images/03-invoice1-internal-delivery-charge.jpg)

4. Add a note and press **Generate**.

![Note and Generate](images/04-invoice1-note-generate.jpg)

5. Result: "Invoice INV-261217-1-00002 generated and sent to the internal delivery queue". The order is now **Invoiced (Partial)**.

![Invoice 1 generated](images/05-invoice1-generated.jpg)

### 1.3 A second open invoice on the same order

Make a second invoice for 1 more cylinder, this time as **Self Pickup**: **INV-261217-2-00002**, ৳1,550.

- Both invoices are open at the same time (item 10).
- The Self Pickup invoice shows a box for the **pickup code**. Its Order Complete button stays disabled until the code is entered.

![Two open invoices](images/06-two-open-invoices.jpg)

---

## 2. Order Complete and Order Cancel by the owner

The owner can now finish or cancel an invoice **without a delivery man**, the same way estimates are handled without a salesman. Each invoice is handled on its own.

**Where:** the order's Invoicing page → each invoice row → **Order Complete** / **Order Cancel**

### 2.1 Order Complete (invoice 1, Internal Delivery)

1. Press **Order Complete** on INV-261217-1-00002.
2. A confirm box explains that it will be marked delivered without a delivery man.

![Complete confirm](images/07-order-complete-confirm.jpg)

3. Confirm. Toast: "INV-261217-1-00002 is delivered".

![Invoice 1 delivered](images/08-invoice1-delivered.jpg)

### 2.2 Order Cancel (invoice 2, Self Pickup)

1. Press **Order Cancel** on INV-261217-2-00002.
2. Type the reason: "Walkthrough test: customer did not come for the pickup".

![Cancel with reason](images/09-order-cancel-reason.jpg)

3. Confirm. Toast: "INV-261217-2-00002 is cancelled and returned in full".

![Invoice 2 cancelled and returned](images/10-invoice2-cancelled.jpg)

**What a cancel does** (the rule agreed for this meeting): the stock goes back to the warehouse, those units are **closed** (they cannot be invoiced again), and the amount comes off the customer's due.

### 2.3 The order afterwards

Back on the Invoicing list, ORD-261217-00002 shows **1 / 3 · Partial**. One cylinder is still left to invoice. The cancelled one did not come back as invoiceable.

![Invoicing list after complete and cancel](images/23-invoicing-list-partial.jpg)

---

## 3. Sales Management → Returns

**Where:** Wholesaler → Sales Management → **Returns** (new page)

- Every cancelled invoice appears here, one row per invoice.
- The list has 5 columns: Invoice (with its return ID under it), Customer, Amount, Status, Action.
- The return made in 2.2 is at the top: **RET-261218-00005**, ৳1,550.

![Returns list](images/11-sales-returns-list.jpg)

**View** opens the full-screen return detail. It shows Return Information (with the reason and who returned it), the products, and the Return Amount. **View Invoice** opens the original invoice.

![Return detail](images/12-sales-return-detail.jpg)

---

## 4. Sales page

**Where:** Wholesaler → Sales Management → **Sales**

- The stat blocks at the top are removed.
- The list has 5 columns: Invoice, Customer, Type, Total, Action.
- The invoice delivered in 2.1 is at the top.

![Sales page](images/13-sales-page.jpg)

The **Type** filter separates POS sales, Orders (purchase orders from buyers) and Salesman orders.

![Type filter](images/14-sales-type-filter.jpg)

**View** opens a full-screen detail laid out like the Purchase Order detail: Sales Information, Product Details with all charges (here the ৳50 delivery charge), Payment History and Payment Summary, with **Print Invoice** and **Collect Due**.

![Sale detail](images/15-sales-detail.jpg)

---

## 5. Customer Pay (wholesaler)

**Where:** Wholesaler → Contacts → **Customers** → Shorno XYZ

Every Purchase History row that still owes money has a **Pay** (card) icon. Dues on this page match what the buyer sees on its own supplier page.

### Fixed during this walkthrough: a returned invoice still counted as owed

Before the fix, ORD-261217-00007 showed ৳2,530 due even though its only invoice had been returned. ORD-261217-00002 showed ৳3,150 (both its invoices).

![Before the fix](images/16-customer-due-before-fix.jpg)

An invoice now owes its total **minus anything returned**. This fix (commit cc22e123) also corrects the buyer's supplier page and both Pay forms.

After the fix:
- ORD-261217-00007 shows **৳0**.
- ORD-261217-00002 shows **৳1,600** (only the delivered invoice).
- The customer's total Due dropped by the returned amounts.

![After the fix](images/17-customer-due-after-fix.jpg)

### Record a payment

1. Click the Pay icon on ORD-261217-00002. The form lists only invoices that still owe money; the returned invoice is correctly left out.

![Pay form](images/18-customer-pay-form.jpg)

2. Set Receive to **৳100**, Payment Account **Cash on Hand**. Due After shows ৳1,500.

![৳100 test payment](images/19-customer-pay-100.jpg)

3. **Save & Close**. Toast: "Recorded ৳100 from Shorno XYZ (BL-261218-00002)". The row now owes ৳1,500.

![Payment recorded](images/20-customer-pay-recorded.jpg)

4. **Payment History** shows the ৳100 against INV-261217-1-00002.

![Payment history](images/21-customer-payment-history.jpg)

---

## 6. Estimate Reference

**Where:** Wholesaler → Sales Management → **Estimates** → open an estimate

**Reference** now shows the supplier's **salesman, with phone number** (First Salesman, +8801841151821).

![Estimate reference, wholesaler](images/22-estimate-reference-wholesaler.jpg)

The retailer sees the same Reference on its copy of the estimate (Purchase Management → Estimates):

![Estimate reference, retailer](images/28-estimate-reference-retailer.jpg)

---

## 7. Retailer: purchase side (Returns, PO page, estimate)

Signed in as the retailer **Shorno XYZ**.

### 7.1 Purchase Management → Returns (view only)

The invoice Algoverse cancelled in 2.2 appears here as a return **from the supplier**. The buyer can only view it; there are no actions.

![Retailer purchase returns](images/24-retailer-purchase-returns.jpg)

![Retailer return detail](images/25-retailer-return-detail.jpg)

### 7.2 Purchase Order page

Purchase Management → Purchase Orders → ORD-261217-00002:

- **Payment Summary** shows Paid ৳100 (the payment from section 5) and a new **Return Amount** line of ৳1,550.

![PO payment summary](images/26-retailer-po-payment-summary.jpg)

- **Order Invoice List** shows one invoice **Delivered** and one **Returned**.
- No OTP/code box is shown for a delivered invoice (item 11).

![PO invoice list](images/27-retailer-po-invoice-list.jpg)

---

## 8. Retailer: customer Pay

**Where:** Retailer → Contacts → **Customers** → Mrs Rahima

This is the same Pay flow as the wholesaler's. It records a manual payment from a consumer customer.

![Retailer customer detail](images/29-retailer-customer-detail.jpg)

1. Click Pay on ORD-260905-OYQF0C and enter **৳100**. Due After shows ৳1,350.

![Retailer ৳100 test payment](images/30-retailer-customer-pay-100.jpg)

2. Save. Toast: "Recorded ৳100 from Mrs Rahima (BL-261218-00001)". The row now owes ৳1,350.

![Retailer payment recorded](images/31-retailer-customer-pay-recorded.jpg)

---

## 9. Consumer checkout (item 22)

Signed in as the consumer **Mrs Rahima**, at the Shorno XYZ store.

**The problem:** switching a cylinder between Exchange and New changed the item price, but the order total did not change. Placing the order was then refused with "Checkout totals changed".

**Now:** the total follows the cart straight away.

1. Omera on **Exchange**: Items total **BDT 2,600**.

![Exchange 2,600](images/32-checkout-exchange-2600.jpg)

2. Switch Omera to **New**: the total updates at once to **BDT 3,100**.

![New 3,100](images/33-checkout-new-3100.jpg)

3. Fill in the delivery details and press **Place order**.

![Checkout form](images/34-checkout-form-filled.jpg)

4. The order goes through: **ORD-261218-00001**, BDT 3,068 (after the shop's ৳32 offer).

![Order placed](images/35-order-placed.jpg)

---

## 10. Retailer Dispatch: Order Complete / Order Cancel

This is the retailer version of section 2, for orders from its own consumers.

**Where:** Retailer → Order Management → Dispatch Orders

### 10.1 Approve and invoice

1. **Order Management**: the new order is Pending Approval. Open it and press **Approve Order**.

![Order management](images/36-retailer-order-management.jpg)

2. **Dispatch Orders**: the order is Ready for Dispatch. Press **Dispatch**.

![Dispatch queue](images/37-retailer-dispatch-queue.jpg)

3. Choose **Delivery** and press **Create Delivery Invoice**.

![Dispatch modal](images/38-retailer-dispatch-modal.jpg)

4. On the **Invoiced** tab, the order has the new **Complete / Cancel** button.

![Invoiced, Complete / Cancel](images/39-retailer-invoiced-complete-cancel.jpg)

### 10.2 Order Cancel (order 1)

1. **Complete / Cancel** opens the choice: **Order Cancel** or **Order Complete**.

![Complete / Cancel modal](images/40-retailer-complete-cancel-modal.jpg)

2. Press **Order Cancel** and type the reason. The modal explains that the stock goes back to the shop, the amount comes off the consumer's due, and the invoice shows under Sales → Returns.

![Cancel reason](images/41-retailer-cancel-reason.jpg)

3. Confirm. Toast: "INV-261218-1-00001 is cancelled and returned in full".

![Cancelled](images/42-retailer-cancelled-toast.jpg)

4. **Sales → Returns** (new retailer page) shows **RET-261218-00006**, ৳3,068.

![Retailer sales returns](images/43-retailer-sales-returns.jpg)

5. The full-screen detail lists both cylinders, the ৳32 discount, and the Return Amount.

![Retailer sales return detail](images/44-retailer-sales-return-detail.jpg)

### 10.3 Order Complete (order 2)

1. A second test order is placed by the consumer: **ORD-261218-00002**, 1 Bashundhara, BDT 1,568.

![Order 2 placed](images/45-order2-placed.jpg)

2. Approve it and create its delivery invoice, as in 10.1. Then press **Complete / Cancel**.

![Complete modal](images/46-retailer-complete-modal.jpg)

3. Press **Order Complete**. Toast: "INV-261218-1-00002 is delivered". The shop hands it over itself, with no delivery man.

![Delivered](images/47-retailer-delivered-toast.jpg)

4. The sale appears at the top of the retailer **Sales desk** as Completed.

![Retailer sales desk](images/48-retailer-sales-desk.jpg)

---

## Test data created

All in the shared test database, on 2026-12-18:

| What | Record |
|---|---|
| Wholesaler invoices | INV-261217-1-00002 (delivered), INV-261217-2-00002 (cancelled → RET-261218-00005), on ORD-261217-00002 |
| Wholesaler customer payment | ৳100 from Shorno XYZ, BL-261218-00002 |
| Retailer customer payment | ৳100 from Mrs Rahima, BL-261218-00001 |
| Consumer order 1 | ORD-261218-00001 → INV-261218-1-00001 cancelled → RET-261218-00006 |
| Consumer order 2 | ORD-261218-00002 → INV-261218-1-00002 completed (delivered) |

## Issues noticed during the walkthrough

1. **Fixed: a returned invoice still counted as due** (section 5). It is pushed as cc22e123.
2. **The order tracker says Delivered too early.** On the wholesaler side, after invoice 1 was completed, the Order Flow Tracker showed **Delivered** for the whole order, even though invoice 2 was still open and 1 cylinder was not invoiced.
3. **Two different "due" figures for the same order.** The retailer's PO page shows Due **৳3,000** for ORD-261217-00002: the whole order, including the cylinder not yet invoiced. The supplier and customer pages show **৳1,500**: only what has been invoiced.
4. **Consumer orders are marked paid but keep a due.** When the retailer completes a consumer order (Order Complete or pickup), the order is marked paid, but no payment amount is recorded. The Sales desk therefore shows these sales as paid, while the retailer's customer page still shows them as due. For example, Mrs Rahima's ORD-260905-OYQF0C shows as paid on the Sales desk but due on her customer page, where the ৳100 test payment was recorded. This behaviour predates this meeting's changes.
5. **Checkout doesn't show the shop's offer discount.** The shop's ৳32 offer appears only after the order is placed (order total ৳3,068 vs ৳3,100 on checkout).
6. **The retailer Sales desk still has stat blocks and 7 columns.** The meeting's Sales-page changes (items 14–17) were made on the wholesaler Sales page only.

## Not in this round

- Mobile items (2, 5, 7, 20, 23): waiting for the client's mobile document.
- Supplier Pay layout (item 3): no change until Finance is done.
