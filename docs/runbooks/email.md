# Email delivery and recovery

Queue email in the transaction that records the originating event. Pass the
transaction's connection to `enqueue_notification` with a stable event ID, an
opaque recipient key and the message type. PostgreSQL keeps the first message
for that combination. The recipient and message body are private payload data.

The worker scans committed notifications on startup and every five seconds.
Each claim assigns a delivery UUID if needed and leases the row for 30 seconds.
Before provider I/O, the worker commits a submission marker. An expired claim
without that marker can be submitted. A claim with the marker goes through
provider history before another submission is considered. The receipt marks
provider acceptance, which is distinct from delivery to the recipient's inbox.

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

Search the same Postmark server and outbound stream by the exact
`metadata_delivery_id`. A single matching acceptance restores the receipt on
the next scan. An empty, unavailable, malformed or ambiguous result keeps the
row in reconciliation. Leave its delivery UUID and submission marker in place.
For a refusal, inspect the sender and provider configuration. The worker scans
unresolved or rejected rows again after one minute. Restores that contain
outstanding notifications must use isolated delivery resources.

## Postmark launch proof

Use a dedicated Postmark Sandbox server with accessible outbound activity, a
verified sender and synthetic recipients. The API test token can validate a
request shape, while the recovery proof requires persisted provider activity.
Use the sandbox credential only in the isolated staging worker.

1. Interrupt the worker after it commits the submission marker and immediately
   before it sends the request. Show that the provider can conclusively rule
   out any accepted or still-in-flight request for that UUID, or that a repeated
   request with the same key is guaranteed to collapse to one acceptance.
   Restart the worker and verify one acceptance and one stored receipt.
2. Interrupt the worker after provider acceptance and before the receipt
   commits. Restart it and verify that the original receipt is recovered using
   the same UUID and that there is one accepted message in provider history.
3. Hide or delay provider activity after a timeout. Verify the row stays in
   reconciliation and an alert reaches the team within five minutes. Restore
   history and verify recovery without another submission.

Record the provider's documented consistency or idempotency guarantee, its
scope and retention, and the request and receipt counts from each run. A
metadata filter correlates an acceptance with its delivery UUID. The filter
alone offers no guarantee of definitive nonacceptance or idempotent submission.
If Postmark cannot establish the guarantee across the required recovery window,
use a provider with durable idempotent submission or authoritative
reconciliation and repeat the proof before pilot mail is enabled.

[Postmark outbound history](https://postmarkapp.com/developer/api/messages-api#outbound-search) ·
[Postmark Sandbox mode](https://postmarkapp.com/developer/user-guide/sandbox-mode)
