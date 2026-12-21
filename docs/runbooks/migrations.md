# Migrations, rolling deployment and rollback

1. Build the web assets with `npm --prefix web ci` and
   `npm --prefix web run build` using the target environment's web settings.
   Prepare the API environment with
   `uv sync --project api --locked --no-dev`. Keep the previous artifacts ready.
2. Use the [backup runbook](backup.md) to capture and independently confirm a
   private recovery point and checksum. Confirm the expanded schema is usable
   from the previous application version.
3. With the target database injected, run
   `uv run --directory api --locked --no-dev alembic upgrade head` once before
   shifting traffic. Run migrations with a migration credential and use
   narrower credentials in the running processes. Confirm revision `0007`
   is applied. When replacing workers that lack the reset email expiry check,
   pause password reset requests at ingress and drain in-flight requests.
   Drain and stop those workers before starting the new worker. Retire any
   older reset scanner before the new scanner starts. When upgrading from
   query-based reset links, pause new reset requests and let existing links
   expire before switching the web and worker together. Confirm reset intake
   is drained and no legacy reset message is still eligible for delivery.
   Users with an older link can request a new one from the unavailable-link
   screen when reset requests reopen.
4. Set the deployment shell variable `TRUSTED_PROXY_IPS` to the verified
   forwarding proxies' comma-separated IPs or CIDRs as described in the
   [README's ingress setup](../../README.md#environments). Start the API with
   `uv run --directory api --locked --no-dev python -m app.serve --host 0.0.0.0 --forwarded-allow-ips "${TRUSTED_PROXY_IPS:?Set trusted forwarding proxies}"`,
   the worker with
   `uv run --directory api --locked --no-dev python -m app.worker`, and the web
   process with `npm --prefix web run start`. Terminate TLS at the operator's
   ingress. Each process receives its own environment.
5. Confirm readiness and verify forwarding on the target ingress before
   shifting traffic. Configure every web ingress layer and its telemetry
   exports to record only the path from the request URI and omit Referer
   values. On the target hostname, visit
   `/reset/confirm?token=reset-ingress-probe-NEVER-A-REAL-TOKEN` with a unique
   suffix. Use the request time or request ID to find the corresponding
   records across the CDN, load balancer, reverse proxy and log or trace
   collectors. Verify the path is visible wherever the request is logged
   and the probe value is absent from access logs, error logs and traces.
   Repeat through any separately configured error or redirect path. Fix
   any leak and repeat the drill before shifting traffic.

   Confirm every email worker checks reset token expiry before allowing the
   probe clients to use the reset request route.
   From one client IP, exhaust its reset allowance with
   distinct test addresses, then request a reset for a seeded account from
   a second client IP. Confirm the seeded account receives the email before
   opening the reset request route to public traffic.
   Add new replicas and drain old replicas after the new ones are healthy. During
   the drill run `bin/operational-proof` and trace successful reads and bid
   receipts through the transition as covered features become available.
6. On a bad release, route to the previous compatible service binaries while
   preserving the live database. Confirm readiness, successful requests and
   accepted receipts. Measure from rollback decision to recovery, targeting ten
   minutes. Test destructive downgrades on restored scratch data before
   scheduling a separate schema operation.

Downgrade to base is for disposable installations. Alembic refuses it if
baseline tables contain rows or if the queue contains queued or running jobs.
The existing marketplace retention guard also applies. A refusal rolls back the
whole downgrade, preserving the records, queued work and starting revision.

Before deploying a worker without reset quarantine or reset email expiry
checks, or downgrading past `0007`, stop admitting new password reset requests
at ingress and drain in-flight requests. Keep the current expiry-aware worker
running until `SELECT count(*) FROM password_reset_requests;` returns zero.
Keep reset email delivery and reconciliation on expiry-aware workers until
`SELECT count(*) FROM notifications WHERE kind = 'reset_password' AND status IN ('pending', 'claimed', 'reconcile');`
also returns zero. Only then start any replacement email worker that lacks the
reset expiry check. Stop the reset-scanning replicas before removing any schema
they use. Start workers compatible with the resulting schema and API.
Revision `0007` refuses to drop the table while any requests remain,
including requests awaiting retry.

On `password_reset_request_unreadable`, check that the API and worker have
the expected `SEAL_KEY` and restore the key used to seal pending work.
Structurally valid requests that fail decryption retry automatically every
30 seconds until they are one hour old. Malformed requests are reported and
discarded. Track the retry queue with
`SELECT count(*) FROM password_reset_requests WHERE retry_at IS NOT NULL;`.

CI exercises an empty baseline, reversal and reapplication. The retained-data
test captures the previous revision's record IDs, account links, cents,
sequence, UTC times and verified fingerprints before moving through the
revision boundary. Expand that test at each supported release boundary as real
accepted bids, receipts, public log entries and orders become available.
