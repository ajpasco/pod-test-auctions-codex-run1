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
   narrower credentials in the running processes. For listing publication,
   confirm `0011_draft_preview_version` is applied before starting the API
   and worker. For password resets, confirm revision `0007` is applied.
   Before switching to account-bound reset requests, pause reset
   intake at ingress and drain in-flight requests. Stop scanners that expect
   the old payload and drain and stop senders that lack the reset expiry check.
   Install the current worker before enabling API replicas that capture account
   identity at intake. The scanner completes legacy requests with no current
   account match and retains those with a match until their one-hour expiration.
   Legacy requests yield no new links. Account holders can submit a fresh
   request after intake reopens, even if the old address window was full.
   Already issued links and queued mail follow their normal expiry and delivery
   rules.
   Deploy the web server that redirects query-based reset links before enabling
   a worker that sends them. The confirmation page continues to accept existing
   fragment links.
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
   exports to record only the path from the request URI and omit Referer and
   redirect response header values. Generate a disposable probe with
   `probe="$(openssl rand -hex 21)A"` and visit
   `/reset/confirm?token=$probe` on the target hostname. Confirm the redirect
   moves the probe to a fragment and the browser shows the unavailable-link
   screen. Use the request time or request ID to find the corresponding
   records across the CDN, load balancer, reverse proxy and log or trace
   collectors. Verify the path is visible wherever the request is logged
   and the probe value is absent from access logs, error logs and traces.
   Repeat through any separately configured error or redirect path. Fix
   any leak and repeat the drill before shifting traffic.

   Confirm every email worker checks reset token expiry and all reset intake
   replicas capture account identity before allowing probe clients to use the
   reset request route.
   From one client IP, exhaust its reset allowance with
   distinct test addresses, then request a reset for a seeded account from
   a second client IP. Confirm the seeded account receives the email before
   opening the reset request route to public traffic.
   For releases that publish listings, follow the
   [listing-photo preflight](#listing-photo-rollout-and-rollback) before
   shifting traffic. Add new replicas and drain old replicas after the new
   ones are healthy. During the drill run `bin/operational-proof` and trace
   successful reads and bid receipts through the transition as covered
   features become available.
6. On a bad release, route to the previous compatible service binaries while
   preserving the live database, including `0011_draft_preview_version` and
   its draft and publication prerequisites. Apply the
   [listing-photo rollback sequence](#listing-photo-rollout-and-rollback)
   before moving general traffic. While scheduled lots or draft
   photo jobs are pending, keep a compatible worker running to activate the
   lots and process the `draft-photos` queue. Confirm readiness, successful
   requests and accepted receipts. Measure from rollback decision to recovery,
   targeting ten minutes. Test destructive downgrades on restored scratch
   data before scheduling a separate schema operation.

## Listing-photo rollout and rollback

Publishing stores `/api/listing-photos/<uuid>` in the listing photo record.
The browser requests that exact URL on the public web origin. The current web
handler forwards it to `GET /listing-photos/<uuid>` on the API. A previous
web or API binary can return 404 even with the expanded database.

Use a dedicated upstream at the public ingress for
`GET /api/listing-photos/<uuid>`, ahead of the default web rule. Forward the
path unchanged to a pool of photo-compatible web replicas. Point their
`API_INTERNAL_URL` to a photo-compatible API pool, separate from the API pool
being rolled back. Every replica in the two pools must support the route.
Keep the browser origin and the persisted URLs stable. Keep the expanded schema
through `0011_draft_preview_version`, the live database, and access to the
same private photo bucket and stored variants. Keep `Cache-Control: no-store`
and configure the ingress and CDN to pass through the response without caching.
Keep legacy `/design/placeholders/…` URLs served by the default web pool or
an asset origin that contains the same files.

Scope the dedicated rule to the published-photo GET path. Keep
`/api/seller/draft/photos/…` on the normal authenticated web/API path with
session and ownership checks and private, uncached responses. The bucket
stays private. The dedicated web handler serves only photo records that the
API can resolve as published media.

| Phase | Default web/API | Published photo GETs | Publication POSTs |
| --- | --- | --- | --- |
| Preflight | Previous | Compatible | Paused |
| Rollout | Mixed | Compatible | Paused |
| Released | Current | Compatible | Open |
| Rollback | Mixed | Compatible | Paused |
| Rolled back | Previous | Compatible | Paused |

1. **Preflight.** Pause `POST /api/seller/draft/publish` at the web ingress
   and `POST /seller/draft/publish` on any independently reachable API
   ingress. Return HTTP 503 while paused and let in-flight publications finish.
   Start the compatible web and API pools after applying the migrations, then
   install the photo rule on every public ingress path. Check readiness on
   each upstream and verify which upstream serves the rule.
2. **Probe the photo route before opening publication.** Rehearse with a
   controlled publication in an isolated environment that mirrors the target
   routing and storage, including a converted photo backed by object storage.
   Retrieve the URLs from the lot response and save the expected WebP bytes
   or their checksums. On the target, request existing persisted photo URLs
   through the public hostname without a session or cache. For a first rollout
   with no persisted URLs, keep the public gate closed and use a controlled
   operator canary through an authorized path to the compatible stack. Use
   its persisted URLs for the same public-ingress probes. Require HTTP 200,
   `Content-Type: image/webp`, and decodable bytes matching the expected
   variant. Verify an unknown public photo UUID returns 404 from the
   compatible API.
3. **Roll out.** Repeat the anonymous photo GETs during mixed traffic and
   after draining the previous replicas. Check that the ordinary web and
   API pools and the worker support publication, and confirm that the photo
   rule still reaches the compatible pools. With publication still paused,
   check a separate unpublished draft's preview and thumbnail through the
   authenticated path as the owner, while signed out, and as a different
   signed-in account. Only the owner should receive image bytes. Reopen
   publishing after those checks pass. Keep a public photo probe running
   through the release.
4. **Roll back.** Close publication and drain in-flight requests before
   moving ordinary traffic. Include photos from publications that completed
   during the drain in the probes. Keep the dedicated photo rule and both
   compatible pools serving before, during and after shifting ordinary
   traffic to the previous binaries. Retain the live database and private
   photo storage. Keep the compatible worker for pending activation and
   photo jobs. Repeat anonymous GETs for the same persisted URLs and compare
   response type and bytes at each transition, including after the rollback
   has settled. Keep publication paused until the compatible publication
   stack is restored and the preflight passes again.

If a probe fails, hold the traffic change and keep publication paused.
Restore the compatible photo pools or deploy a compatible forward fix before
continuing. Retire the dedicated pools only after every replacement web and
API replica can serve the existing URLs from the retained data and the public
ingress probes pass against the replacement.

Downgrade to base is for disposable installations. Alembic refuses it if
baseline tables contain rows or if the queue contains queued or running jobs.
The existing marketplace retention guard also applies. A refusal rolls back the
whole downgrade, preserving the records, queued work and starting revision.

During a binary rollback, keep `0007_watch_operations` applied. Keep the API
and web components that handle Watch and Unwatch operation IDs in service so
delayed retries can still match their original receipts. If the rollback
requires older components for those routes, pause Watch and Unwatch writes at
ingress and drain in-flight requests before switching. Resume writes once all
serving components handle operation IDs again.

For a separate schema downgrade past `0007_watch_operations`, pause and drain
Watchlist writes first. Run Alembic from a release that includes the Watchlist
receipt guard. The migration holds an exclusive lock while checking and
dropping the table. It permits the downgrade only when the receipt table is
empty. If it refuses, keep the live schema and receipts and recover using
compatible binaries or a forward fix.

During an API or web rollback, retain the credential-safe redirect for reset
links already sent. Retain revision `0007` on binary rollback. Pause reset
intake at ingress and drain in-flight requests before switching any reset
intake or worker process to an earlier release. Keep the compatible worker
running with the restored API or web binaries while the request queue drains.

Check the target worker's reset scanner and email sender separately.

- Before starting any scanner that expects the old `email\norigin` payload,
  stop the compatible scanner after it drains the queue. With intake still
  paused and all scanners stopped, confirm
  `SELECT count(*) FROM password_reset_requests;` returns zero. If requests
  remain, keep the compatible worker running to process them and repeat the
  check. A worker with no reset scanner can run with the request queue intact.
- Before starting a sender that lacks the reset expiry check, drain and stop
  all email senders, including email queue workers. Stop reset scanners
  before parking the mail so they cannot add unparked rows. Run
  [`park-reset-email.sql`](park-reset-email.sql) against the live database.
  The infinite lease keeps pending, claimed and reconciling reset mail out of
  the earlier sender's queue while preserving delivery IDs, submission markers
  and payloads. Keep manual reconciliation paused for parked rows.

Keep intake paused until an API that captures account visibility, a compatible
scanner and an expiry-aware sender are running together again.

To resume reset delivery, stop the older senders before clearing the hold.
If mail was parked, use the current expiry-aware release to set `lease_expires_at` to `NULL`
for rows in `notifications` with `kind = 'reset_password'`,
`status IN ('pending', 'claimed', 'reconcile')` and
`lease_expires_at = 'infinity'::timestamptz`. The current sender checks provider
history for previous submissions and checks token validity before sending.
Start the current scanner and sender, then reopen reset intake.

For a separate schema downgrade past `0007`, keep reset intake paused and
let the current scanner clear the request queue before stopping it.
Revision `0007` refuses to drop the table while any requests remain,
including requests awaiting retry. Unresolved reset mail stays parked in
`notifications`, which is retained when downgrading to `0006`.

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
