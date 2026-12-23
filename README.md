# Lotline

Lotline is an invite-only live auction marketplace for bidders, sellers and
operators. This baseline brings up the web, API and worker processes and includes
a local two-account example. See the [product requirements](docs/prd.md) for the
auction flows and the [technical plan](docs/spec.md) for their contracts.

## Fresh clone

Install Git, Docker with Compose v2, and Node.js **22.23.5** (the LTS release
pinned in `web/.node-version`). Run commands from the checkout root.

```sh
bin/setup
bin/seed
```

Setup uses **uv 0.13.8**. If it is missing or a different version is installed,
the script downloads the versioned installer from
`https://astral.sh/uv/0.13.8/install.sh` into `.pod/tools`. To install it
yourself, use that same installer. Setup installs Python **3.14.10**, runs
`uv sync --locked` and `npm ci`, sets this worktree's Git hooks, starts
development PostgreSQL and applies Alembic migrations. Lockfiles pin
Next.js **16.5.3**, FastAPI **0.168.3**, SQLAlchemy **2.1.10** and Procrastinate
**3.5.3**.

Run one command in each of three terminals with the same environment.

```sh
bin/start api
bin/start worker
bin/start web
```

Open `http://127.0.0.1:3000` or the configured `POD_PORT` for the live catalog.
Use the featured arrows to switch lots and Next page to browse beyond the
first 24 cards. The demo deadlines are relative to the first seed. Use a
fresh local database to replay the starting countdowns.

Below the catalog on the home page, open Sample account A to see the camera
and B to see the turntable. The API issues an expiring local sample session and
filters records by that session's account. Use
`bin/sent-messages` to inspect the synthetic sent-message record. To add
100,000 live listings to Browse for a proof run, follow the
[disposable database setup](load/README.md#local-browse-proof) for `bin/seed-proof`.

`bin/seed` also loads local marketplace fixtures and is safe to rerun. To load
only one feature and its prerequisites, use `bin/seed --feature ratings`, for example.
Available features are `accounts`, `listings`, `auctions`, `watchlist`,
`payments`, `notifications`, `delivery`, `ratings`, `admin`, `sessions`,
`verification`, `catalog`, `search`, `invites`, `password-reset`, `drafts` and `publish`.

To try catalog search, enter **Portland Oregon** to find the Porsche by its public
location. Search **sample live catalog** and choose **Highest price** to browse
a sorted result set across two pages. **Clear filters** returns to Live with
Ending soonest sorting. On a phone, tap the search icon to expand the filters.
With the local worker running, `bin/seed --feature delivery` queues a sample
email. Use `bin/sent-messages` to see its subject once the worker accepts it.
The sample accounts are `demo-bidder@lotline.invalid`,
`demo-seller@lotline.invalid` and `demo-admin@lotline.invalid`. They share the
public developer fixture password `Lotline sample account 2026`.
To try Sell, sign in as `demo-draft-seller@lotline.invalid` with the same
password. Open **Sell** to edit the saved draft and preview its two sample
photos. Choose **Publish listing** to open it immediately, then follow **View
listing** or **My listings** from the confirmation. Run `bin/seed --feature publish`
to try a scheduled start as `demo-scheduled-seller@lotline.invalid` with the same
password. Adjust the start in Sell if the seeded time has elapsed. The local worker
activates the lot when the server reaches that time and processes new photo uploads.
In a fresh local database, `bin/seed --feature drafts` restores the Start now example.

Hosted drafts use the existing `R2_BUCKET` credentials. Keep the bucket
private and allow browser `PUT` requests from `APP_HOST` with the
`Content-Type` header through R2 CORS. Disable age-based expiration rules for
`draft-originals/`. Conversion and seller removal queue original deletion after
the two-minute upload URL expiry and a fifteen-minute grace period for in-flight
uploads. When reconciling abandoned uploads, preserve keys referenced by private
draft photos and published listing photos. Apply migrations through
`0011_draft_preview_version` before starting the API and worker. Existing
drafts retain their details and photos. Sellers who opened a preview before
the upgrade need to preview again before publishing. The worker consumes the
`draft-photos` queue and scans scheduled auctions. Keep the draft, publication
and preview version migrations applied during an application rollback. Alembic
guards stored drafts, publication records and photo variants during a schema
downgrade.

To try sign-in from a live lot, open `/browse` and find
**Hasselblad 500C/M with 80 mm Planar** on the first page of a freshly seeded catalog.
Open the lot and choose **Sign in to bid**. Use the sample bidder and password
above. The app returns to the same lot. **Sign out** returns to Browse.
Use the documented loopback address during development so the browser accepts
the Secure session cookie. Each local web port has its own session. Sign in
again if your browser still has a session from before this change.

To try email preferences, sign in as the sample seller and open **Account
settings**. A fresh seed has Outbid and Ending within an hour turned off for
the seller. Change a choice, save, then return to settings to see it persisted.

To try invitations, sign in with the sample admin from Browse and choose
**Invite a user**. Send to a sample address such as `jordan@example.com`.

With the local worker running, `bin/sent-messages` shows the invitation email
subject. The 20-invite allowance resets at midnight UTC.

To walk registration in a fresh local database, start the web and API with
the worker stopped. Run `bin/seed --feature accounts` and open
`/join?token=lotline-sample-invite` using the web origin. Register
`demo-invite@lotline.invalid`, then read the sample's queued confirmation URL:

```sh
APP_ENV=development DATABASE_URL="$(bin/db development url)" \
  bin/toolchain --uv-only uv run --directory api --locked python -m app.sample_data.registration
```

Open that URL and confirm to land signed in on Browse. For a fresh hosted
environment, use the [first-admin runbook](docs/runbooks/first-admin.md).

To walk password reset locally, start the web and API with the worker stopped.
Run `bin/seed --feature password-reset`, choose **Forgot password?** on
**Sign in**, and request a link for `demo-reset@lotline.invalid`. Deliver the
message through the local mail sink. The command verifies the recipient and prints the link.

```sh
APP_ENV=development DATABASE_URL="$(bin/db development url)" \
  bin/toolchain --uv-only uv run --directory api --locked python -m app.sample_data.password_reset
```

Open the link, save a new password and sign in with it.

The Hasselblad lot is live for three days from its first seed. When it expires,
run `bin/setup` and `bin/seed --feature sessions` in a fresh checkout, then
start the app there using the commands above. Set a free `POD_PORT` on each
command if the original app is still running.

The other fixtures include scheduled and live lots, sold and unsold outcomes,
a cancelled lot with a sealed bid, and a paid test order with a rating.

`bin/seed --baseline-only` loads just the worked example. The test runner uses
it to exercise baseline migrations before creating marketplace records.

## Environments

| Environment | Database and resource scope |
| --- | --- |
| Development | Docker project and persistent database derived from this checkout's absolute path |
| Test | Separate Docker project and disposable database reset on each `checks/test` invocation |
| Staging | Operator-provisioned database and external resources under a `staging-…` namespace |
| Production | Operator-provisioned database and external resources under a `production-…` namespace |

Docker binds the local databases to loopback and assigns free ports by default.
Development web and API use `POD_PORT` (default 3000) and the next port.
Playwright uses offsets +4 and +5 for the web and API servers, +6 for the
session isolation server and +7 for the error logging server on IPv4.
The catalog retry test uses +6 and +7 on IPv6 loopback.
When `POD_PORT` is set, development and test PostgreSQL use offsets +2 and +3.
`POD_DATABASE` overrides the test database name inside its own project. Docker
assigns free loopback ports to both disposable databases in the fresh-clone setup
test. `bin/db development identity` and `bin/db test identity` print the project,
database and requested port.
The existing `lotline` project on `127.0.0.1:54329` is reserved.

Use `APP_ENV=development`, `test`, `staging` or `production`.
`.env.example` lists variables and contains empty values for hosted credentials.
Pass settings through the process environment. Start and seed commands obtain
the checkout's local database URL from Compose. The demo and developer
commands are available in development and test.

For hosted processes, provision a PostgreSQL database named with the
underscored resource namespace prefix such as `production_lotline_app` and
matching R2 bucket prefixes such as `production-lotline-photos`. Use dedicated
database roles, storage credentials and buckets, provider test data, email
credentials, monitoring projects and fingerprint publication targets in each
environment. Use HTTPS for public origins and TLS for database connections.
Put the database user, host, port and database name in `DATABASE_URL`.
The connection defaults to port 5432 when a hosted URL omits the port.
Hosted API, worker and migration connections use `sslmode=verify-full` by
default and reject any other explicit mode. Use `sslrootcert` for the
database CA bundle if needed. The backup hook always verifies the server
using `BACKUP_DB_ROOT_CERT`. Leave `PGHOSTADDR`, `PGSERVICE` and `PGOPTIONS` unset.

- **Web** uses `APP_HOST`, `API_INTERNAL_URL` and `SENTRY_DSN_WEB`. Set
  `API_INTERNAL_URL` to an HTTPS origin. Development and test also accept
  HTTP on `localhost`, `127.0.0.1` or `[::1]`. Use the web project's HTTPS
  Sentry DSN, including the public key and project ID.
  Next.js sends scrubbed server errors to Sentry. Browser-only errors show
  a retry action in the page.
- **API** uses `APP_HOST`, `API_HOST`, `DATABASE_URL`, `RESOURCE_NAMESPACE`,
  `SEAL_KEY`, `CSRF_SECRET`, `ADMIN_EMAIL`, `SUPPORT_EMAIL`,
  `STRIPE_SECRET_KEY` (test mode), `STRIPE_WEBHOOK_SECRET`, the image R2
  variables and `SENTRY_DSN_API`.
- **Worker** uses `APP_HOST`, `DATABASE_URL`, `RESOURCE_NAMESPACE`,
  `SEAL_KEY`, `MAIL_FROM`, `RESEND_API_KEY`, the R2 account, credentials, image and
  backup buckets, `FINGERPRINT_REPO`, `FINGERPRINT_REPO_TOKEN` and
  `SENTRY_DSN_API`. Hosted workers require curl 8.4 or later with HTTPS and a
  trusted CA bundle. Use separate Resend credentials for staging and
  production. The email runbook covers the hosted recovery proof and the
  operator command for recording confirmed provider outcomes. [Email runbook](docs/runbooks/email.md)
  Give the API and worker the same high-entropy `SEAL_KEY` within each
  environment, stored separately from database backups. Deploy workers with
  invite decryption and HTML delivery before enabling the API that queues
  sealed invitation emails. See [Email delivery and recovery](docs/runbooks/email.md).
  Keep the key stable while sealed messages are pending. Local API and worker
  processes share an automatically created key in a checkout-local ignored file.
- **Operator backup** uses the production database, a PostgreSQL server CA,
  dedicated R2 credentials and a Cloudflare API token that can read the bucket's
  public domain settings. See [backup and restore](docs/runbooks/backup.md).

Apply a per-client rate limit at the public ingress for
`POST /api/auth/password-reset` (start with five requests per minute per
client IP, using the ingress's trusted client address). Keep the corresponding
API endpoint reachable only through the web service, or apply the same policy
to `POST /auth/password-reset` at its ingress. On requests to Next.js, overwrite
`X-Lotline-Client-IP` at the ingress with the verified client IP and restrict
direct access to Next.js. The web proxy forwards that address to the API.
Start the API with `--forwarded-allow-ips` listing only the IPs or CIDRs of
proxies that supply verified forwarding headers. If using an API ingress,
configure it to preserve verified addresses from the trusted web service and
overwrite forwarded addresses on direct public requests. Budget one additional
database connection per API replica for reset intake.

At every public web ingress, including the CDN, load balancer and reverse
proxy, log the request method and path. Omit raw request URIs, query strings,
Referer values and request bodies from access logs, error logs and exported
telemetry. Reset email links carry the credential in the query string. The
web server launched by `npm --prefix web run dev` or `npm --prefix web run start`
redirects the request before it reaches Next.js. It moves the credential into
a URL fragment, which the browser reads locally and sends in the reset check
and confirmation POST bodies. Omit redirect response headers from telemetry.
Disable click tracking for reset emails and verify that the delivered link
reaches the redirect intact. Verify ingress logging using the
[pre-traffic drill](docs/runbooks/migrations.md).

## Checks

```sh
checks/test
checks/lint
checks/types
```

The existing GitHub PR workflow runs these checks and the secret scan.
Install the pinned toolchain through `bin/setup` first. Tests use PostgreSQL,
Python and Node vectors, and headless Playwright Chromium. The engine setting
is `PLAYWRIGHT_BROWSER=chromium` in `web/playwright.config.ts` and is shared
by local and hosted runs. On Linux install browser system dependencies once
with `npm --prefix web exec -- playwright install --with-deps chromium`.
`checks/test` reads the founder's `Full tests on:` choice from
`docs/spec.md` on every run. With `this computer` selected, GitHub skips
the browser suite and local runs still execute it.
After building the web app, the browser suite resets and seeds the disposable
test database so live auction fixtures start with fresh deadlines.
Playwright starts the worker with `--photos-only` so it can convert uploads
while registration tests inspect confirmation messages still in the email queue.

`checks/lint` uses Ruff, ESLint, dependency audits, redacted Gitleaks and both
stack rule checks. Gitleaks uses Docker when the CLI is unavailable.
`checks/types` checks strict Python and TypeScript and detects OpenAPI drift.
Regenerate the contract after a deliberate API change with `bin/openapi`.
The command also finds the pinned uv installed by setup in `.pod/tools`.

## Release and rollback

The founder operates the runtime. Build all processes from one commit and
use the [migration runbook](docs/runbooks/migrations.md) for the backup,
Alembic upgrade, readiness checks and rolling replacement order.
Before opening listing publication, pin `GET /api/listing-photos/<uuid>`
on the public web origin to compatible web and API replicas and verify real
photo responses. Keep that route, the expanded database and the private
photo bucket available throughout rollback. Pause and drain publication
before switching ordinary traffic to earlier binaries. Follow the
[listing-photo rollout and rollback drill](docs/runbooks/migrations.md#listing-photo-rollout-and-rollback).
Apply revision `0007` before starting a worker that scans pending password
resets. Drain email workers that lack the reset token expiry check before
running the reset delivery probe or opening reset requests to public traffic.
The email worker also requires revision `0006`. See the
[email runbook](docs/runbooks/email.md).
`release.config` uses a single path pattern, `api/**`, for the backup gate.
Every API change triggers a backup, including changes to `api/alembic.ini`,
migration revisions and their supporting files.
The founder authorizes the release and manages deployment separately.

Use [health and alerting](docs/runbooks/health.md) to monitor web, database and
worker readiness. Use [backup and restore](docs/runbooks/backup.md) for daily
dumps and isolated restore drills. To roll back, restore the previous
compatible application binaries against the live database and follow the
[migration runbook](docs/runbooks/migrations.md) to verify retained data and
the ten-minute recovery target. Follow the runbook's separate checks for
reset scanners and email senders before switching workers.
During an API or web rollback, keep an email
worker that supports sealed invitations running with the original `SEAL_KEY`
until all pending sealed invitations have been delivered. Pause and drain
password reset intake before switching reset components to an earlier release
or downgrading past revision `0007`.
See
[load and operational proofs](load/README.md).
