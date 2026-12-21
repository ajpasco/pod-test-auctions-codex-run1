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
   is applied before starting any worker that scans password reset requests.
4. Start the API with
   `uv run --directory api --locked --no-dev python -m app.serve --host 0.0.0.0`,
   the worker with
   `uv run --directory api --locked --no-dev python -m app.worker`, and the web
   process with `npm --prefix web run start`. Terminate TLS at the operator's
   ingress. Each process receives its own environment.
5. Confirm readiness, add new replicas and drain old replicas after the new
   ones are healthy. Keep workers overlapping during the transition. During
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

Before downgrading past `0007`, stop admitting new password reset requests
at ingress and drain in-flight requests. Keep the current worker running
until `SELECT count(*) FROM password_reset_requests;` returns zero. Let
pending reset email finish delivery or verify the replacement worker can
deliver it. Replace the scanning worker with the compatible previous worker
and confirm all reset-scanning replicas have stopped before running the
downgrade.
Revision `0007` locks the table and refuses to drop it while requests remain.
If the refusal persists, check worker health and the reset scan alerts
before retrying.

CI exercises an empty baseline, reversal and reapplication. The retained-data
test captures the previous revision's record IDs, account links, cents,
sequence, UTC times and verified fingerprints before moving through the
revision boundary. Expand that test at each supported release boundary as real
accepted bids, receipts, public log entries and orders become available.
