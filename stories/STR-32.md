# STR-32: Expire unpaid orders and notify the seller
Requirements: REQ-7, REQ-8, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/orders/, web/components/orders/, api/app/payments/expiry.py, api/app/payments/reconcile.py, api/app/jobs/order_expiry.py, api/app/notify/templates/unpaid.py, api/app/sample_data/order_expiry.py, api/tests/test_order_expiry.py, web/e2e/order-expiry.spec.ts

## What

- At the deadline reconcile the hosted payment state under lock before marking Unpaid. Retry unresolved provider status durably.
- Send the required seller notice once with the affected order link. The order explains the missed deadline and checkout is unavailable.
- Accept verified delayed on-time evidence via the shared reconciliation path. Derive public unpaid count from current order state when the profile feature enables it.

[Mockup](../docs/mockup.html#order-expired) · [seller order unpaid](../docs/mockup.html#seller-order-unpaid) · [email unpaid](../docs/mockup.html#email-unpaid)

## Out of scope

Payouts and real charges.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Confirmed unpaid at cutoff | works | The order becomes Unpaid once and the seller receives one required notice. |
| Provider status is inconclusive | fails properly | Keep reconciliation pending with a durable retry. Do not send a premature unpaid notice. |
| Timely payment event appears after cutoff or repeats | edge | Record it once as Paid and reflect the current status in unpaid totals. |

## Notes

Needs STR-3, STR-29, STR-30 and STR-31.
