# Payable includes wholesalers (2026-12-25)

Accounts Payable listed only suppliers added by hand. It now also lists the wholesalers a shop orders from on Bikalpo, for the retailer and for a wholesaler who buys from another wholesaler. The layout is the same.

| | Before | Now |
|---|---|---|
| Mirpur Bazar Store owes | ৳57,95,568 (Meghna Group) | ৳58,89,410.37 (Meghna Group and Algoverse Wholesale ৳93,842.37) |
| Rahman Trading House owes | nothing shown | ৳23,690 (Algoverse Wholesale) |

| Before | After |
|---|---|
| ![before](before.png) | ![after](after.png) |

| Phone before | After |
|---|---|
| ![before](phone-before.png) | ![after](phone-after.png) |

## Rules

- What counts: delivered invoices, less returns and payments. It is the rule of the wholesaler's Receivable page, so both sides show the same amount. An invoice on its way is not owed yet.
- Date is the day of the oldest unpaid delivery.
- Pay on a wholesaler opens the same Bill window as the supplier's page, on the oldest unpaid order. To pay a different order, open the supplier by its name.

![pay window](pay-window.png)

## Tested

A test payment of ৳100 from Mirpur to Algoverse (BL-261225-00002, kept): Mirpur's Payable and Algoverse's Receivable both went to ৳93,742.37, and Cash on Hand went down by ৳100. A new test compares both pages for every buyer and wholesaler in the database.

## Good to know

- The Ledger's Supplier Payable is ৳4,304 lower than this page. That is money Algoverse owes back for returned goods or money paid ahead; Receivable shows the same ৳4,304 beside its total.
- "Balance" on the supplier's own page is higher, because it also counts invoices that are not delivered yet. Not changed.
