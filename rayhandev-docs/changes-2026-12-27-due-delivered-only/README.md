# Balance and Due count only delivered goods (2026-12-27)

The Balance at the top of the supplier's and the customer's page, and Due on the customer's page, also counted invoices whose goods were not delivered yet. So they were higher than Payable and Receivable. Now they count only delivered goods, for the retailer and the wholesaler.

**Why:** Rony's CONSUMER document, Step 08. The customer owes once the goods are received. Money paid before that is an advance.

| Live data | Before | Now | Payable / Receivable |
|---|---|---|---|
| Mirpur's page of Algoverse (supplier) | ৳3,29,914.80 | ৳85,251.07 | ৳85,251.07 |
| Algoverse's page of Mirpur (customer) | ৳3,29,914.80 | ৳85,251.07 | ৳85,251.07 |

## Not changed
- The order list. It still shows what is due on every invoice, so its rows can add up to more than the Balance.
- **Pay**: an order can still be paid before delivery.
- Suppliers added by hand: their due already started when the goods were received.
- The finance pages and their totals.

## Good to know
- The due shown beside a customer in the POS is the same number, so it follows this rule too.

## Checked
- New test on the local copy: for every customer and supplier, these pages show the same due as Receivable and Payable (`SUPPLIER_PAYABLES_DB_TEST=1`).
- Live data, only read: Mirpur, Rahman Trading House and the consumer match too.
- Router tests: 249 pass. No new type errors.

## Pictures (live data)
| Supplier's page before | Now |
|---|---|
| ![](supplier-before.png) | ![](supplier-after.png) |

| Customer's page before | Now |
|---|---|
| ![](customer-before.png) | ![](customer-after.png) |

| Phone, supplier | Phone, customer |
|---|---|
| ![](supplier-phone.png) | ![](customer-phone.png) |

## Code
`deliveredDue` in `packages/api/src/services/invoice-balance.ts`, used by `routers/customer-pages.ts` and `routers/helpers/supplier-pages.ts`.
