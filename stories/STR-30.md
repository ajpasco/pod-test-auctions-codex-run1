# STR-30: Record confirmed test payments once
Requirements: REQ-7, REQ-8, REQ-12, REQ-14, REQ-15
Visible: yes
Product: yes
Files: api/app/routers/payment_webhooks.py, api/app/payments/events.py, api/app/payments/reconcile.py, api/app/jobs/payment_events.py, api/app/notify/templates/payment_received.py, api/app/sample_data/payment_events.py, api/tests/test_payment_events.py, web/e2e/payment-status.spec.ts

## What

- Accept only verified raw-body Stripe test events and persist their stable IDs. Reconcile the order under lock using buyer’s order, amount, currency and provider confirmation time.
- Record one timely payment and reference. Consume delayed proof of on-time confirmation once, including after expiry, and preserve the original fee.
- Update the buyer/seller view to Paid and queue the optional payment-received notification once. Keep card fields at Stripe.

[Mockup](../docs/mockup.html#paid-order) · [seller order](../docs/mockup.html#seller-order) · [email paid](../docs/mockup.html#email-paid)

## Out of scope

Issuing hosted sessions and marking an unpaid order at expiry.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Valid test-mode confirmation | works | The payment reference and status are recorded once and both parties see Paid. |
| Signature, mode, order, amount, currency or deadline mismatch | fails properly | Refuse or record the applicable nonpayment outcome without a paid transition. |
| Delay a timely confirmation and deliver the event three times | edge | One Paid order, one fee calculation and one applicable payment email. |

## Notes

Needs STR-3, STR-7, STR-21 and STR-29.
