# Email delivery and recovery

Queue email in the transaction that records the originating event. Pass the
transaction's connection to `enqueue_notification` with a stable event ID, an
opaque recipient key and the message type. PostgreSQL keeps the first message
for that combination. The recipient and message body are private payload data.

The dedicated email queue allows one running scan and one waiting scan across
replicas. The scheduler waits five seconds between attempts and cancels a defer
that takes more than five seconds, including one blocked by a competing queue
insert. It retries timeouts and transient database errors. It reports
`email_scan_scheduling_stalled` once per worker after one minute of consecutive
scheduling failures and keeps retrying. Either inserting a scan or confirming
one is already queued resets the alert. Other scheduling errors fail the
worker and use its normal error reporting. The scanner claims eligible rows in
the order they became due, using a 30-second notification lease. The worker
commits the delivery UUID, first submission time and provider credential
scope before the outbound request. An expired lease without a submission
marker can send immediately. A lease with a marker requires authoritative
acceptance evidence or a provider-guaranteed replay. A receipt records
provider acceptance.

Delivery database transactions have a five-second client deadline and a
four-second PostgreSQL statement deadline. A blocked receipt write leaves
the submission marker available for recovery after lease expiry. The scan
can continue with other eligible notifications.

Apply Alembic revision `0006` before starting the new worker. During rolling
replacement, previous workers with a wildcard queue subscription continue to
claim ordinary jobs. Only workers explicitly subscribed to `email` can claim
email scans and delivery jobs. Rolling back the application binaries leaves
this routing and the pending notification rows in place. When an email worker
returns, it resumes delivery from those rows.

Before switching to Resend, retain the previous worker configuration in the
environment's secret store. If rolling back to a worker that uses Postmark,
restore that configuration before starting the previous worker, including its
valid `POSTMARK_API_TOKEN` and corresponding `MAIL_FROM`. The previous worker
requires the Postmark token at startup. Use the same database and resource
namespace.

Hosted workers use Resend. A replay sends the same request with the original
delivery UUID as the `Idempotency-Key`. Resend retains keys for 24 hours and
returns the original result for an identical accepted request. The worker
allows replays for 23 hours from the original marker, leaving an hour for
clock skew and network delay. Use synchronized worker and database clocks.
A provider error or missing receipt leaves the original marker in place.
Hosted workers require curl 8.4 or later with HTTPS and the runtime's trusted
CA bundle. Each call runs in its own process with a ten-second deadline covering
DNS, connection, submission and response reading. The worker kills and reaps the
process at the deadline or when cancellation interrupts the call. A timeout
leaves the delivery in reconciliation because the provider may already have
accepted it.

## Local proof

Run `bin/seed --feature delivery` and `bin/start worker` in the checkout, then
run `bin/sent-messages` to find “Sample durable Lotline delivery.” Repeating the
seed or restarting the worker leaves a single sink entry. Development and test
use the checkout's PostgreSQL sink, which reserves one row per notification and
stores only the subject.

## Recover an unreadable email payload

`email_payload_decryption_failed` means the worker could not open a sealed
message. The worker keeps the payload for retry after one minute and makes no
provider request on that attempt. Check that the API and all workers in the
target environment use the same `SEAL_KEY`. Restore the key used when the
message was queued from that environment's secret store and restart the affected
processes. Keep the sealing key stable until the old queue has drained.

Use the notification's `submitted_at` to determine whether a prior delivery
needs provider evidence. With no submission timestamp, the restored worker can
send directly. If a submission timestamp exists, follow the provider
reconciliation steps below for that original attempt.

## Reconcile an alert

`email_reconciliation_required` identifies an unresolved outcome.
`email_delivery_rejected` identifies a provider refusal that was safe to retry.
`email_scan_scheduling_stalled` identifies repeated failures to schedule a
scan. Check database connectivity and look for open transactions holding a
lock on the email queue. Confirm that pending notifications drain after access
recovers or the lock clears.
`email_delivery_database_stalled` identifies a timeout or operational database
error while claiming, marking a submission, accessing the local sink or
recording an outcome. Check connectivity and open transactions holding
notification or local sink locks. Once access recovers, verify that the
original submission resolves to its provider receipt.
These events use the worker's configured error reporting. Ensure the alert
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

In the restricted Resend activity view, find candidates using the original
send time, sender and recipient. Retrieve each candidate by email ID and
confirm that its `delivery_id` tag equals the original delivery UUID. Use the
matching record's Resend email ID as the receipt.
Within the replay window, the next successful keyed replay records the
receipt. After the cutoff or a credential change, use the original provider
account to confirm the outcome. For a legacy Postmark message, use the
original server and correlate the UUID with the `delivery_id` metadata.
Multiple matches, an empty search, a timeout and an API error from a later
request are inconclusive. Leave the row in reconciliation and escalate to
provider support if evidence is inconclusive. The worker rechecks unresolved
or rejected rows after one minute.

Record a single confirmed acceptance with the provider's message receipt
UUID. Run this from the deployed checkout with the target environment's
worker database configuration. Use the row ID, delivery UUID and `attempts`
value from the query above. Keep the provider evidence in the restricted
incident record.

```sh
uv run --directory api --locked python -m app.jobs.delivery \
  "$NOTIFICATION_ID" "$DELIVERY_UUID" "$ATTEMPTS" --accepted-receipt "$PROVIDER_RECEIPT"
```

To authorize another send, first ensure all workers that can submit this
delivery are stopped and no older submission can still be issued. Obtain
definitive evidence from the original provider that every prior request for
this UUID was refused and cannot still be accepted. Correct the cause of
that refusal, then use the guarded command with the reviewed row and evidence.
Resume delivery workers after the command succeeds.

```sh
uv run --directory api --locked python -m app.jobs.delivery \
  "$NOTIFICATION_ID" "$DELIVERY_UUID" "$ATTEMPTS" --definitively-rejected
```

The command applies only to the matching submitted attempt in reconciliation
or with an expired claim. If a worker has claimed it again or recorded an
outcome, re-read the row and recheck the evidence. Acceptance records the
receipt and ends retries. Definitive rejection clears the submission marker
and makes the same UUID eligible for a new submission. The command leaves
the row unchanged if the receipt is already assigned to another delivery.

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
[Resend email retrieval](https://resend.com/docs/api-reference/emails/retrieve-email) ·
[Postmark outbound history](https://postmarkapp.com/developer/api/messages-api#outbound-search) ·
[Postmark Sandbox mode](https://postmarkapp.com/developer/user-guide/sandbox-mode)
