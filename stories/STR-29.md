# STR-29: View buyer and seller orders
Requirements: REQ-2, REQ-8, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/orders/, web/app/(sell)/my-listings/, web/components/orders/, web/components/sell/ListingRow.tsx, api/app/routers/orders.py, api/app/payments/order_views.py, api/app/sample_data/orders.py, api/tests/test_order_views.py, web/e2e/orders.spec.ts

## What

- Buyer and seller follow the order link to the same auction and see Awaiting payment, Paid or Unpaid with final amount and deadline.
- Show the 5% fee and net seller amount to the seller. Link the order from My listings and preserve the status on return from checkout.
- Keep payment reference and other private data scoped to the authorized participant and appropriate view.

[Mockup](../docs/mockup.html#winner-order) · [seller order awaiting](../docs/mockup.html#seller-order-awaiting) · [paid order](../docs/mockup.html#paid-order) · [seller order](../docs/mockup.html#seller-order) · [order expired](../docs/mockup.html#order-expired) · [seller order unpaid](../docs/mockup.html#seller-order-unpaid)

## Out of scope

Provider checkout initiation, payment ingestion and ratings.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Winner and seller open the same order | works | Status and amount agree. The seller’s fee and net reconcile. |
| Unrelated signed-in account or guest opens the order | fails properly | Refuse the private read. |
| Final amount produces a half cent fee | edge | Round the fee up and retain the exact cent difference for the seller. |

## Notes

Needs STR-2, STR-14 and STR-21.
