# Email delivery and recovery

Queue email in the transaction that records the originating event. Pass the
transaction's connection to `enqueue_notification` with a stable event ID, an
opaque recipient key and the message type. PostgreSQL keeps the first message
for that combination. The recipient and message body are private payload data.

The dedicated email queue schedules a scan every five seconds and allows one
running scan and one waiting scan across replicas. It claims eligible rows in
the order they became due, using a 30-second notification lease. The worker
commits the delivery UUID, first submission time and provider credential
scope before the outbound request. An expired lease without a submission
marker can send immediately. A lease with a marker requires authoritative
acceptance evidence or a provider-guaranteed replay. A receipt records
provider acceptance.

Hosted workers use Resend. A replay sends the same request with the original
delivery UUID as the `Idempotency-Key`. Resend retains keys for 24 hours and
returns the original result for an identical accepted request. The worker
allows replays for 23 hours from the original marker, leaving an hour for
clock skew and network delay. Use synchronized worker and database clocks.
A provider error or missing receipt leaves the original marker in place.

## Local proof

Run `bin/seed --feature delivery` and `bin/start worker` in the checkout, then
run `bin/sent-messages` to find “Sample durable Lotline delivery.” Repeating the
seed or restarting the worker leaves a single sink entry. Development and test
use the checkout's PostgreSQL sink, which reserves one row per notification and
stores only the subject.

## Reconcile an alert

`email_reconciliation_required` identifies an unresolved outcome.
`email_delivery_rejected` identifies a provider refusal that was safe to retry.
Both events use the worker's configured error reporting. Ensure the alert
destination is monitored and reaches the team within five minutes.

Use the restricted worker database to inspect the outstanding rows. Record the
notification ID and delivery UUID in the operator's evidence. Keep recipient
addresses and message payloads in the database or the restricted provider
console.

```sql
SELECT id, delivery_id, status, attempts, submitted_at, lease_expires_at
FROM notifications
WHERE status = 'reconcile'
   OR (status = 'claimed' AND lease_expires_at <= clock_timestamp())
ORDER BY created_at;
```

In the restricted Resend activity view, correlate the original delivery UUID
with the `delivery_id` tag and confirm the sender, recipient and receipt.
Within the replay window, the next successful keyed replay records the
receipt. After the cutoff or a credential change, retain the row for manual
reconciliation. Preserve the original UUID and submission marker. A failed
request or an empty search is inconclusive. For a definitive refusal, inspect
the sender and provider configuration. The worker rechecks unresolved or
rejected rows after one minute.

Use separate staging and production credentials with separate provider
resources. Keep the credential and sender steady while submitted rows are
unresolved. During a credential rotation, drain or reconcile those rows
before removing the old credential. Rows marked by the earlier Postmark
worker have no Resend credential scope. Reconcile them in the original
Postmark server. Keep hosted delivery disabled during isolated database
restores.

## Hosted launch proof

Run against isolated Resend test resources and synthetic recipients. Record
the key scope and lifetime, the provider acceptance count and the worker
receipt for each case.

1. Interrupt the worker after it commits the marker and just before it sends
   the request. Restart it and verify one acceptance and one recorded receipt.
2. Interrupt after provider acceptance and before receipt commit. Restart
   within the replay window and verify the same receipt and one acceptance,
   including when a duplicate request arrives while the first is in flight.
3. Make the provider outcome and replay unavailable. Verify that the row
   stays unresolved and the alert reaches the team within five minutes. After
   the replay cutoff, verify that no outbound replay occurs.

Postmark remains a candidate only if a dedicated Sandbox server with retained
activity demonstrates equivalent guarantees. Its metadata lookup must either
establish definitive nonacceptance, including any still-in-flight request, or
Postmark must guarantee that submissions with the same key collapse to one
acceptance across the recovery window. A single matching history result can
establish acceptance. An empty result is inconclusive. The Postmark API test
token validates request shape and the recovery proof requires durable
provider records. Repeat both interruption cases and the inconclusive case
before enabling Postmark.

[Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys) ·
[Postmark outbound history](https://postmarkapp.com/developer/api/messages-api#outbound-search) ·
[Postmark Sandbox mode](https://postmarkapp.com/developer/user-guide/sandbox-mode)
