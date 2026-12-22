# Retailer and Warehouse Fulfillment Route Status

This document records the operational route handoff and distinguishes active pages from ancillary, stub, legacy, and deliberately missing work.

## Active fulfillment flow

| Stage | Warehouse route | Retailer route | Status | Owner responsibility |
|---|---|---|---|---|
| Order Management | `/warehouse/dashboard/order-management` + `/[id]` | `/dashboard/incoming-orders` + `/[id]` | Active | Review, Order Approval, or cancellation |
| Invoicing | `/warehouse/dashboard/invoicing` | On the order: `/dashboard/incoming-orders/[id]` | Active | Create invoices and select Delivery or Self Pickup; retailer remains full-only and idempotent, one invoice per order. Both old `/dispatch-orders` routes redirect |
| Delivery | `/warehouse/dashboard/delivery-management` | `/dashboard/delivery` + `/[id]` | Active | Warehouse batches invoices into owner-scoped Delivery Groups; retailer delivers each invoice (Order Complete, Cancel Invoice, Assign Delivery). Old retailer `/delivery-management` redirects |
| Delivery Team | `/warehouse/dashboard/delivery-team` | `/dashboard/delivery-team` | Active | Owner-scoped rider CRUD and availability |
| Assign Orders | `/warehouse/dashboard/delivery-team/assignments` | `/dashboard/delivery-team/assignments` | Active | Group-centric rider assignment |
| Rider Assignment | `/warehouse/dashboard/delivery-team/assignment` | `/dashboard/delivery-team/assignment` | Active | Rider-centric workload and assignment |
| Rider execution | delivery subdomain `/dashboard` and `/deliveries/[id]` | Same | Active | Start trip, OTP delivery, failed, and returned actions |
| Return History | delivery subdomain `/dashboard/returns` | Same | Active | Rider- and owner-scoped history |

Retailer operational labels use **Pending Approval** and **Approve Order**. The Consumer Journey remains a simplified projection and continues to show **Store confirmed**.

## Ancillary, stub, legacy, and missing routes

| Surface | Classification | Current use |
|---|---|---|
| Warehouse Delivery Areas | Ancillary | Functional warehouse configuration; not copied to retailer scope |
| Warehouse Delivery Tracking | Stub | Linked raw-fetch page; not a source for the active flow and not copied |
| `/deliveryman/dashboard` | Legacy redirect | Redirects all deliverymen to the canonical delivery subdomain |
| `/deliveryman/dashboard/active-route` | Legacy compatibility | Directly reachable, unlinked from active navigation |
| `/deliveryman/dashboard/empty-packs` | Legacy compatibility | Directly reachable, unlinked from active navigation |
| `/deliveryman/dashboard/reconciliation` | Legacy compatibility | Directly reachable, unlinked from active navigation |
| `/deliveryman/dashboard/performance` | Legacy compatibility | Directly reachable, unlinked from active navigation |
| Settlement workflow | Missing | Not built in this phase; existing rider collection fields are unchanged |
| Third-party delivery | Missing | Not built for retailer fulfillment |
| GPS, packs, reconciliation, performance rebuild | Missing | Deferred; legacy direct routes are compatibility only |

## Retailer capability differences

Retailer fulfillment reuses the warehouse desk pattern but disables quantity adjustment and partial invoices. Approval moves directly to `ready_for_dispatch`; the order detail page creates one full `internal_delivery` invoice or a `self_pickup` invoice. Self-pickup generates a Pickup OTP, removes delivery charge, and completes on the order detail page without a Delivery Group. Multiple compatible consumer delivery invoices may share one store-owned Delivery Group.
