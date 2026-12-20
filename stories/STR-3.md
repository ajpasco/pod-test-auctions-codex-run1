# STR-3: Deliver and recover durable email
Requirements: REQ-7, REQ-15
Visible: no
Product: no
Files: api/app/notify/delivery.py, api/app/notify/provider.py, api/app/notify/queue.py, api/app/jobs/delivery.py, api/app/sample_data/delivery.py, api/tests/test_delivery.py, docs/runbooks/email.md

## What

- Persist one notification per event, recipient and type in the originating transaction. Lease deliveries and assign a stable delivery ID before external submission.
- Recover leases and reconcile authoritative provider history after a crash or timeout. Resend only with definitive nonacceptance or provider-guaranteed idempotency. Flag unresolved deliveries.
- Route isolated local sends to Story 0’s message sink and document the Postmark guarantee the test-mode proof must establish.

## Out of scope

Event-specific recipients and templates.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Committed notification with healthy delivery | works | The selected adapter accepts it and the receipt is recorded once. |
| Timeout with an inconclusive provider lookup | fails properly | Keep the row pending and alert for reconciliation without resending. |
| Crash before send or just after provider acceptance | edge | Restart and resolve to exactly one provider-accepted message in each case. |

## Notes

Needs STR-1.

Use a provider with the approved durability guarantees if Postmark cannot prove them.
