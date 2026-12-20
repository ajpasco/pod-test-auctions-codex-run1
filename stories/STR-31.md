# STR-31: Open hosted test checkout with a hard cutoff
Requirements: REQ-8, REQ-12, REQ-13, REQ-14, REQ-15
Visible: yes
Product: yes
Files: web/app/(account)/orders/, web/components/orders/CheckoutAction.tsx, api/app/routers/checkout.py, api/app/payments/checkout.py, api/app/payments/reconcile.py, api/app/jobs/final_checkout.py, api/app/sample_data/checkout.py, api/tests/test_checkout.py, web/e2e/checkout.spec.ts

## What

- Let only the winner open Stripe test Checkout for the correct total before the effective-close-plus-48-hour deadline. Keep card fields at the provider and show the test-mode label.
- Reserve session creation under the order lock, reuse the open session across tabs and retries, and recheck winner, status and database time before returning the URL. Allow only immediate cards and disable expired-session recovery.
- Bound each hosted session by the order deadline. Reconcile an earlier session at expiry and prepare or reuse a final session two hours before cutoff even for a buyer who has never opened checkout. Match the approved earlier-session expiry cap, replacement and retry rules.
- Return cancelled, declined and provider-error paths to the named order with a retry while still eligible.

[Mockup](../docs/mockup.html#checkout) · [checkout cancelled](../docs/mockup.html#checkout-cancelled) · [payment failure](../docs/mockup.html#payment-failure) · [winner order](../docs/mockup.html#winner-order)

## Out of scope

Real payments, payouts and Unpaid notices.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| First visit in the final minutes | works | Reuse the prepared final session and complete an on-time test payment. |
| Non-winner, paid or expired order requests checkout | fails properly | No usable URL is returned. |
| Two tabs request checkout and one session is open when the deadline passes with the app worker paused | edge | Return the same eligible session during the window and verify Stripe itself refuses post-deadline submission. |

## Notes

Needs STR-29 and STR-30.

Provider expiry behavior requires a Stripe test-mode proof. Include the order context from [BUG-10](BUG-10.md).
