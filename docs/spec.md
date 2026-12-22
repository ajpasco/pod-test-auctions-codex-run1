Chosen tier: Medium

Chosen stack: Next.js front end, FastAPI (Python) API, PostgreSQL

Chosen host: none yet

Full tests on: GitHub

# Lotline architecture choices

| Tier | Architecture | Stack | Capacity to plan for | Build time, one by one | Monthly outside services, estimate |
| --- | --- | --- | --- | --- | --- |
| Simple | monolith, layered (one app, folders by job) | Incompatible with the specified Next.js front end and separate FastAPI service | — | — | — |
| Medium | front end + back-end API, layered or feature folders | Next.js / TypeScript, FastAPI / Python, PostgreSQL | Pilot of 1,000 concurrent viewers on one lot, 50 bids/s, 100,000 searchable listings | 23–92 AI hours | About $15 |
| Complex | services split by product area, domain-driven (each service owns its data, a bounded context) | Same web stack, FastAPI services, PostgreSQL per service, event broker | Planning scenario of 10,000 concurrent users across lots, a million listings | 34–136 AI hours | About $44 at pilot usage |

**Recommendation: Medium.** The approved PRD records the choice explicitly. “The founder's picks are Medium, Next.js with TypeScript, FastAPI with Python, PostgreSQL and full tests on GitHub.” Medium keeps bid acceptance, deadline extensions and settlement within one database transaction boundary. Consider Complex when two backend teams regularly need independent releases, or load proofs show catalog traffic prevents bids from meeting the 500 ms p95 target after indexing and separate API replicas. [Founder's words and REQ-15](prd.md)

### Simple

A single application cannot preserve the founder’s separate Next.js front end and FastAPI back end, so Medium is the first eligible tier.

### Medium

Next.js serves bidder, seller and admin screens. FastAPI owns authorization, bids and settlement in one PostgreSQL database. Seller edits, confirmed cancellations and bids lock the same auction row. Under lock, a seller change checks ownership, eligibility and absence of accepted bids. If a bid committed first, return the REQ-2 AC5 locked message. If the seller committed first, the bidder sees the revised terms or cancellation before a bid can be accepted. Bid acceptance checks the effective deadline against database time under lock and acknowledges only after commit.

A Python worker scans due lots on startup and every 250 ms, skips locked rows and rechecks state and deadline under lock. Closing commits the outcome, the sold lot’s unique order and its notification and publication jobs together.

Each API replica listens for committed sequence changes. It pushes price, count and deadline to public WebSockets, and changed positions only to sockets authenticated as the affected bidder. The public channel carries no private maximum or account ID. Versioned snapshots repair sequence gaps on reconnect. The close-load proof measures commit-to-display for both streams against one second.

Plan for 2–6 engineers, 100,000 indexed listings and millions of bids. Start the proof with two API replicas (2 vCPU/2 GiB each), a web process and worker (1 vCPU/2 GiB each) and SSD PostgreSQL (2 vCPU/8 GiB). At 50 bids/s on one lot, a mean lock hold of 20 ms consumes the entire serialization budget, even with spare API replicas.

For 46 stories, sequential option A takes 23–92 AI hours. At its midpoint, graph option B takes 32–58 elapsed hours. Outside services cost about $15/month at pilot usage. Extracting services later takes an estimated 50–100 AI hours. Keep the web client, API contracts, log format and verifier vectors.

### Complex

Next.js calls five FastAPI services through a gateway. Each owns its PostgreSQL database. Catalog owns drafts, photos, watchlists and a search projection updated by revision. Auctions owns published listings, bids, closing, logs and publication. Under the lot lock, it rejects seller edits and cancellations after the first accepted bid and rejects bids at or after the effective end by database time. Auctions workers scan on startup and every 250 ms, skip locked lots, then recheck the deadline and open state under lock. One transaction records the close and its outgoing events. Payments inserts one order per sold auction under a unique constraint. Notifications deduplicates by event, recipient and message type.

Producers commit versioned events with their state and relay them to the broker after commit. Consumers deduplicate redeliveries. Every Auctions WebSocket replica receives each relevant revision through broker fan-out and pushes price, count and end time to lot subscribers. Private positions go only to sockets authenticated as the affected bidder. A sequence gap or reconnect triggers a fresh authorized snapshot. The close-load proof measures both streams from commit to display within one second. Restart proofs measure a single close within one second of the effective end during service, or of recovery after a full outage.

Accounts owns identity and coordinates deletion across services. Plan for several teams and ten hot lots. A saturated lot lock or broker delay beyond the display budget exhausts this design. Across 68 stories, A takes 34–136 AI hours, B about 47–85 elapsed at the midpoint. Outside services cost about $44/month at pilot usage. Regional expansion requires redesigning auction ownership and recovery.

### Build and deployment assumptions

- Complex sizes for 10,000 viewers across ten lots, a million listings and tens of millions of events. Assume four 2-vCPU Auctions replicas, a 4-vCPU/16-GiB SSD Auctions database, separate indexed catalog storage and independent broker consumers.
- Complex adds 22 stories to Medium’s 46. Allow eight for data-boundary migrations, eight for events and replay, four for routing and operations, and two for cross-service account deletion.
- Before a Complex account deletion, Accounts fences off new bids and listings and drains admitted writes. Auctions reports blockers and its last settlement event. Payments processes through that event before checking buyer and seller obligations. Accounts returns blockers and lifts the fence, or persists the deletion decision and retries each service’s unlinking until acknowledged.
- Medium uses the supplied story estimate. Complex adds work for the five Python services above. Allow 0.5–2 AI hours per story. The midpoint examples illustrate elapsed time at equal scope. At any build size, parallel work takes roughly 55–100% of sequential time, with total AI usage and cost about the same plus repeated integration checks. Parallel builds consume usage faster. Decide scheduling after story dependencies are known.
- Hosting is build-only. The founder handles deployment. Deliver environment-based settings, standard database setup with reversible migrations, a health endpoint and written deployment, backup, restore and rollback steps. Hosting, databases and broker operations are excluded from the dollar figures.
- Staging, production, development and test each get separate data and resource namespaces. Local development and CI use a dedicated database. Keep Docker project `lotline` and PostgreSQL at `127.0.0.1:54329` untouched.
- Full tests run on GitHub. Capacity and timing figures are planning estimates until the published load, restart and rollback proofs run.
- Pin the source design’s Next.js 16.5 December security patch on Node.js LTS, FastAPI 0.168.3 on Python 3.14, SQLAlchemy 2 and Procrastinate 3.5.3 in the project lockfiles. The source retains Python 3.14 for wheel availability. [Supplied versions and rationale](../idea/tech-spec.md)
- For REQ-7, insert one notification per event, recipient and message type in the originating transaction. A worker leases it and persists a stable delivery ID before submitting. Recover expired leases on startup. On confirmed rejection retry, and on confirmed acceptance record the provider receipt. After a timeout or crash during submission, reconcile the ID against authoritative provider history before resending. Retry only after definitive nonacceptance or under a provider-guaranteed idempotency key. Keep unresolved rows pending and alert for reconciliation. An empty search result alone cannot authorize a resend.
- The pilot proof must interrupt delivery immediately before submission and immediately after provider acceptance and recover one accepted message in both cases. The supplied files do not establish Postmark’s reconciliation guarantees. Use the Postmark estimate subject to that proof, or select a provider with durable idempotent submission or authoritative reconciliation.
- Budget for 10,000 emails/month. For pilot billing assume 6 GB-month of photos and 4 GB-month of retained backups, 100,000 write/list operations and one million reads/month. The supplied R2 snapshot includes 10 GB then $0.015/GB. Request allowances are unverified. The 100,000-listing search proof uses seeded records and does not imply 100,000 sets of stored photos.
- For Sentry Developer assume one operator, 1,000 error events/month, no paid tracing or replay, and an alert to the team within five minutes. The supplied snapshot gives plan prices but no event quota or alert entitlement. The $0 estimate depends on both covering this usage. Reprice if usage, alerting or team access exceeds the plan.

### Picks for Medium

| Decision | Pick and reason | Estimated monthly cost | Alternatives the founder may choose |
| --- | --- | --- | --- |
| Stack | Next.js App Router and TypeScript for catalog rendering and interactive bidding. FastAPI with SQLAlchemy and Alembic for authorization, transactions and reversible schema changes. PostgreSQL also backs Procrastinate jobs and cross-instance notifications. | $0 software license fees | Within the chosen stack, use a database-backed job loop in place of Procrastinate if the team takes responsibility for leases and retries. |
| Where it runs | Build for founder deployment on a standard host with durable PostgreSQL and support for a long-running worker and WebSockets. | Founder-managed | Build only |
| Email | Resend for invitations, account recovery and auction/order messages, with a bounded idempotent replay window. | $15 planning estimate from Postmark | Postmark or Amazon SES, subject to the delivery proof |
| Storage | Cloudflare R2 for lot photos and private backups with separate access controls. | About $0 at assumed usage | Amazon S3 |
| Payment | Stripe test Checkout keeps card fields at the provider. Reconcile orders against verified payment events. | $0 (estimate, no source) | Adyen test account |
| Monitoring | Sentry for the five-minute error alert target. | About $0 for Medium | Honeybadger |
| External publication | Public GitHub repository for independently retrievable final fingerprints. Browser and standalone verifier compare against the published record. | $0 (estimate, no source) | Public feed on an independent domain |

### Pilot scope shared by the eligible tiers

**Bid confirmation (REQ-2/3/5/12).** In Medium’s API and Complex’s Auctions service, confirmation carries the lot, entered maximum, reviewed listing revision, reviewed minimum in cents and a submission ID. Under the lot lock, recover any committed result for the same bidder and identical submission first. For a new submission, check auction state and deadline, then compare the reviewed revision and minimum with the current listing revision and the minimum recomputed for this bidder. A seller edit or changed minimum requires fresh review even if the entered maximum still qualifies. Return the current terms, price, count, minimum and effective end. The form retains the maximum, refreshes the countdown and requires explicit confirmation of the new review. Only a bid that passes the server’s eligibility checks can append an entry and receive a receipt.

**Order links in Complex (REQ-4/7/8).** Auctions records the effective close timestamp, winner and final price in its sold event. Payments consumes that event and commits its processed-event ID, the order unique to this lot, and an order-created event in one transaction. The payment deadline is the auction close timestamp plus 48 hours, including after a delayed delivery or replay. Notifications creates the winner and seller emails from the order-created event, which carries the committed order ID. Delaying Payments must delay both emails. Delivering either event twice must still yield one order and one working link per recipient.

**Restore in Complex (REQ-8/15).** For the pilot, keep the five separately owned databases in one PostgreSQL cluster. A daily physical backup and archived write-ahead log give them one recovery point. Include the backup identifier and target log position in the restore manifest. At that position every producer’s retained outgoing events, every consumer’s processed IDs, orders and pending delivery records recover with the corresponding business data. Keep outgoing events for the entire backup recovery window. In an isolated restore, start with an empty broker and replay retained events in producer sequence with their original IDs, including previously relayed events. Consumers skip committed IDs and finish outstanding work. Keep external delivery disabled during the drill. Before launch and monthly, restore across a sale with Payments lagging, replay twice, verify every recovered log and reconcile each sold lot to exactly one matching order, original deadline and one notification record per required recipient. For release rollback, roll back application binaries against the live compatible schema so bids accepted after backup survive.

Both tiers use Pydantic request and response models for PRD field limits and distinct public and bidder-only responses. The Medium API and Complex Accounts service hash passwords with pwdlib and Argon2. The Medium worker and Complex Catalog worker decode and validate uploads with Pillow and pillow-heif, accepting JPEG, PNG and HEIC and producing public WebP variants only after validation. [Founder’s technical design](../idea/tech-spec.md#how-the-hard-parts-work)

Medium runs email delivery, payment-event processing, photo conversion, fingerprint publication and nightly backups as Procrastinate jobs in its shared database. Complex keeps Procrastinate for those jobs in the responsible service’s own database. Its broker carries events between services and fans out live revisions. On receipt, a service records the event ID and schedules any local work in one transaction before acknowledging delivery. Both tiers run the deadline scan independently of the job backlog. [Jobs and ownership](../idea/tech-spec.md#picks-for-medium)

Invite-only bidders and sellers use the same account. Admins manage invites, accounts, listings and ratings with an immutable audit trail. Visitors browse, search, inspect profiles and verify results. Keep live maximums private, seal cancelled bids, reveal settled bids under per-auction pseudonyms and unlink identities on eligible account deletion. Use the approved local Geist and original placeholders in the responsive catalog, bid review and receipt journeys. The production rules in REQ-3 govern every lot. [Approved PRD](prd.md) · [Approved mockup](mockup.html) · [Design files](design/)

Both tiers must pass the PRD proofs, including exactly-once settlement, receipt recovery, 48-hour test payments, restored logs, rolling releases with zero lost accepted bids and rollback within ten minutes. Plan for daily backups, a restore before launch and monthly thereafter, and 99.5% monthly pilot uptime. [Published proof tests](prd.md#published-proof-tests)

### Founder-only settings

Production values remain pending until deployment preparation. The founder supplies the web and API domains, sender and support addresses, first admin email, public fingerprint repository and team alert destination. The deployment environment supplies separate database URLs, sealing and CSRF secrets, test payment and webhook credentials, email token, storage account/bucket credentials and public photo URL, monitoring DSNs and a repository publication credential. Production startup validates required settings. Secret values belong in the runtime environment.

## Engineering: Medium

### Architecture diagram

```mermaid
flowchart LR
  browser[Browser]
  subgraph runtime[Founder-operated environment]
    web[Next.js App Router]
    api[FastAPI replicas]
    worker[Python closer and Procrastinate workers]
    db[(PostgreSQL)]
  end
  browser <-->|HTTPS pages and same-origin /api| web
  web <-->|HTTP typed requests and responses| api
  browser <-->|WSS public stream or scoped private stream| api
  api <-->|SQL transactions and LISTEN notifications| db
  worker <-->|Due lots, leased jobs, heartbeat and backup reads| db
  browser -->|Presigned private upload| r2[(Cloudflare R2)]
  r2 -->|Public photo variants| browser
  worker <-->|Private originals, variants and private backups| r2
  api -->|Test checkout session| stripe[Stripe test]
  browser <-->|Hosted test checkout| stripe
  stripe -->|Signed payment webhook| api
  worker <-->|Prepare final Checkout Session and retrieve payment status at expiry| stripe
  worker <-->|Mail submission and delivery status| mail[Resend]
  worker <-->|Read existing fingerprint and create missing final record| repo[Public GitHub repository]
  repo -->|Independent fingerprint| browser
  repo -->|Published record| cli[Standalone Node verifier]
  browser -->|Downloaded JSON| cli
  web -->|Scrubbed errors| sentry[Sentry]
  api -->|Scrubbed errors| sentry
  worker -->|Scrubbed errors| sentry
```

### Code structure

Use Next.js route groups and FastAPI routers as described in the framework references below. Domain packages give the HTTP API and closer one implementation of price, deadlines and settlement.

```text
web/app/(public)/         Browse, search, lot detail, public profiles and Verify
web/app/(account)/        Sign-in, registration, settings, Watchlist, My bids and orders
web/app/(sell)/           Listing forms, preview and My listings
web/app/admin/            Invitation, moderation and audit pages under /admin
web/components/           Reusable views and client controls for forms, live lots and receipts
web/lib/                  api.ts (OpenAPI client), live.ts (socket and snapshots), format.ts, env.ts
web/lib/verify/           Portable log verifier used in the browser and by Node
web/e2e/                  Playwright journeys and responsive states
api/app/                  main.py assembles routers, dependencies.py resolves access, settings.py reads configuration
api/app/routers/          Resource-specific HTTP and WebSocket adapters
api/app/accounts/         Invitations, sessions, limits, preferences and deletion
api/app/auctions/         Listing lifecycle, bid admission, pricing, deadlines and close
api/app/log/              Public entries, private seals, reveals, receipt lookup and publication
api/app/payments/         Checkout, provider events, expiry and reconciliation
api/app/notify/           Recipient selection, delivery claims and retries
api/app/db/               SQLAlchemy models, engine and session setup
api/app/worker.py         Closer loop and Procrastinate task entry point
api/alembic/versions/     Ordered, reversible schema changes
api/tests/                pytest domain, API, database and worker integration suites
tests/vectors/            Shared pricing, receipt and log fixtures
tools/verifier/           Independently runnable Node CLI for an exported log
load/                     k6 scenarios and published proof measurements
```

**One bid from review to receipt.** The Next.js client posts the reviewed terms, maximum and submission ID through its same-origin API rewrite. FastAPI validates the session and CSRF header. The bid handler locks the account against concurrent deletion or suspension and the lot against other bids, edits and closes. Recover an identical committed submission before charging the bid limit again. Reject reuse of the ID with different input. Under lock, read PostgreSQL `clock_timestamp()`, check seller exclusion, confirmation, rate limit, reviewed revision, minimum and effective end. A stale review returns the fresh snapshot for explicit confirmation. For an eligible bid, compare each bidder’s highest maximum, breaking ties by first acceptance at that amount. Apply REQ-3’s increment at the runner-up maximum, capped by the leader’s maximum. With one bidder use the starting price.

Commit the private bid, public sealed entry, any extension, lot revision, receipt, required notification rows and transactional NOTIFY together. Return the stored outcome after commit. Every API replica receives the revision and sends authorized views. A private WebSocket uses a short-lived single-use ticket issued through the session-authenticated API, bound to the lot and user. Check origin and session validity and close revoked subscriptions. On connect, reconnect or revision gap, subscribe and buffer changes while reading the authorized snapshot, then apply newer revisions in order. Recover a missed database listener connection by resynchronizing its subscribers. Disable confirmation until current.

**Live lists (REQ-5).** The catalog (including its featured lot), Watchlist, My listings and My bids register the lot IDs on their current page with `lib/live.ts`. Subscribe once per displayed lot per tab, share its revisioned state with any open detail or review, and release unused subscriptions when the page or filters change. Apply public price, bid count, status and effective end together and recalculate the countdown from the new end. My bids also subscribes to the authenticated bidder’s position for each displayed row. On a gap or disconnect, mark affected values last seen, show Reconnecting and retain the draft. Buffer changes during snapshot recovery as above and refresh the list query if a change affects membership or sort order.

In the close-load proof, open catalog, Watchlist, My bids and detail on separate clients across replicas. Correlate committed revisions with rendered values using synchronized clocks. Measure commit to visible change for each view, including the affected bidder’s private position and extended deadline, against the one-second limit. Disconnect and reconnect one client and compare its recovered list, countdown and position with the authorized snapshot.

### Data and settlement

- Store USD as BIGINT cents and instants as timestamptz. Index live deadlines and listing search vectors. Use a deterministic lot-ID tiebreaker for each catalog sort. Unique keys cover auction/sequence, auction/pseudonym, bidder/auction/submission, user/watch, auction/order, provider event ID, order/rater and notification event/recipient/type.
- Make log entries and admin actions append-only with database permissions and update/delete triggers. Keep account links and sealed material outside the public payload. Use the supplied chained SHA-256 format and randomly salted commitments, with a versioned byte encoding pinned by shared Python/JS vectors. Sold reveals append evidence, unsold logs contain no bids, and cancellations retain sealed entries. Record the seller’s distinct auction pseudonym at opening for the independent seller-exclusion check. Public snapshots, notifications and exports omit account IDs and live maximums.
- The closer locks and rechecks due lots as specified in Medium. For a sale, set the order deadline to effective close + 48 hours and commit its link before email delivery. Lock the order when applying a verified Stripe event. Validate test mode, buyer’s order, currency, amount and provider-confirmed payment time. Reconcile against Stripe at expiry before sending an unpaid notice, retry unresolved status durably and accept delayed evidence of timely payment once. Derive unpaid counts from current order state. Compute the 5% fee with half-up cent rounding.
- Enforce the same cutoff inside Stripe test Checkout. Persist each session ID and its provider expiry. Under the order lock reserve an idempotent session creation, reuse the open session across tabs and retries, and check winner, order state and database time again before returning its URL. Disable expired-session recovery and allow only immediate card payments.
- Set the session’s `expires_at` to the order deadline whenever Stripe permits that expiry. For an earlier checkout, cap expiry at the earlier of the provider’s maximum and two hours before the deadline. A durable worker reconciles that session at its expiry. For every order still awaiting payment two hours before cutoff, create or reuse the final session expiring at the deadline, even if the buyer has never opened checkout. Retry transient failures while the requested expiry is still permitted. Both worker and API use the same reservation, reconcile any previous session and confirm it is closed before replacing it. In the final minutes the winner can reuse the prepared session. Never issue a URL whose provider expiry exceeds the deadline. The hosted page then expires even during an app outage.
- Prove the boundary in Stripe test mode. First visit in the final minutes and complete an on-time payment. On another order keep checkout open across expiry with the worker paused and verify Stripe refuses the submission, then recover and reconcile one Unpaid outcome. Delay and replay notification of the first payment and verify one Paid order with the original fee.
- Account deletion rechecks blockers in the transaction that revokes sessions and unlinks pseudonyms. Bids, new listings and settlement coordinate with that check using account/lot locks in consistent order or retried serializable transactions. Purge identifying settings, tokens and contact data, including pending delivery payloads. Retain anonymous order history and log evidence. Admin moderation records the actor, reason and outcome atomically.
- Publication retries use a stable per-auction path. Compare any existing record to the expected fingerprint before marking publication complete. Report a mismatch and keep the evidence accessible. Verify pending outside records separately from failed checks. The local publication HTML and JSONs illustrate UI states. Production resolves the independently configured repository.

### Production practices

- **Continuous checks.** Every change runs `checks/test`, `checks/lint` and `checks/types` on GitHub. Cover auction rules, API contracts, concurrency and jobs in `api/tests/`, shared receipt vectors in Python and Node, and bidder, seller and admin journeys in headless Chromium. Include the migration retention check below. Dependabot opens weekly dependency updates for both apps. Apply the same checks to those pull requests.
- **Error reporting.** Configure `@sentry/nextjs` for the web app and the Sentry Python SDK for FastAPI and the worker. Apply the same redaction policy in each SDK before transmission.

- **Configuration.** Validate settings at process startup according to the process that consumes them. Require `APP_HOST`, `API_HOST`, `API_INTERNAL_URL`, `DATABASE_URL`, `SEAL_KEY`, `CSRF_SECRET`, `ADMIN_EMAIL`, `MAIL_FROM`, `SUPPORT_EMAIL`, `RESEND_API_KEY`, Stripe test `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_BACKUP_BUCKET`, `R2_PUBLIC_BASE_URL`, `SENTRY_DSN_WEB`, `SENTRY_DSN_API`, `FINGERPRINT_REPO` and `FINGERPRINT_REPO_TOKEN`. Reject absent or placeholder production values. Configure the founder’s alert destination in Sentry. Keep backup credentials, sealing keys and old decryption keys available to the restore operator. Expose only browser-required public settings.
- **Errors and monitoring.** Map domain failures to stable status/code/field responses and PRD copy. Send structured request IDs, user IDs and scrubbed errors to stdout/Sentry. Exclude private maxima, request bodies, query strings, emails, cookies and credentials. Web and API expose `/healthz`, including a database readiness probe on the API. Workers heartbeat every ten seconds. Alert within five minutes on errors or absence of a fresh worker heartbeat for 30 seconds. Record uptime against the monthly target.
- **Access.** Hash passwords with pwdlib/Argon2. Store hashes of opaque session and one-use account tokens. Use Secure, HttpOnly, SameSite=Lax session cookies and CSRF checks on browser writes. Enforce expiry, suspension, ownership, admin roles and REQ-1/11/15 limits in the API across replicas. Validate fields with Pydantic. Issue short-lived scoped R2 uploads and verify decoded image type, count and size before publishing WebP variants. Apply CSP and security headers. Scan dependencies, source and secrets on every change.
- **Data recovery.** Run nightly consistent PostgreSQL dumps to private R2. Retain the corresponding photo objects and a manifest of versions and keys required to restore them. Before launch and monthly, restore to an isolated database with external sends disabled, verify all logs, orders, photos and outstanding jobs, and record the result. A release rollback keeps the live database and every accepted bid.
- **Operator deployment.** Document setup and rolling replacement in the README. Back up, apply `alembic upgrade head` once, start web, API and worker builds from the same SHA, admit ready replicas and drain old ones. Overlap closers during replacement. Keep contracts and expanded schema compatible with the previous release. Rehearse switching processes back to the previous SHA within ten minutes while measuring continuous reads and bid acceptance. The founder provisions the runtime and executes the deployment.

## Baseline for Story 0

- Provide `bin/setup` for local setup. Document the pinned uv version and installation step, provision Python 3.14 with uv, then run `uv sync --locked` in `api/` and `npm ci` in `web/`. Create the checkout-specific development database and apply migrations. Use the same uv version, Python and lockfile in GitHub Actions and invoke backend checks with `uv run`.

- Scaffold the two apps and worker, environment validation, lockfiles, health endpoints and a README for setup, configuration, migrations, backup, restore and rolling rollback. Give this checkout its own PostgreSQL database, Docker project name and port. Use fresh isolated test data on GitHub. Keep the existing local Lotline instance untouched. Provide development seed and explicit 100,000-listing proof seed commands.
- **Full regression for batch QA:** `checks/test`. On every invocation it reads the founder-owned `Full tests on:` line above. With GitHub selected, run the full suite locally and in GitHub Actions. Only when it reads `Full tests on: this computer` and `GITHUB_ACTIONS=true`, skip slow end-to-end tests and print exactly “Slow tests skipped on GitHub; they run on this computer before each merge.” Only the founder changes that line.
- Run pytest against real PostgreSQL for API contracts, authorization, concurrent writes, retries and close/recovery. Pin public/private response shapes and run shared pricing and verification vectors with pytest and Node’s test runner. Run Playwright end to end against the running stack through `checks/test`. Use one shared engine selection in `web/playwright.config.ts` and document it in the README. Install and run headless Chromium only, the default requested coverage for web QA.
- CI exercises Alembic from an empty database and across each supported release boundary. At the previous revision seed representative records, including accepted bids, receipts, log entries and orders as those tables become available. Capture their IDs, relationships, amounts, sequence, timestamps and public fingerprints. Upgrade, downgrade to the seeded revision and re-upgrade. After each step compare the retained records to the original snapshot and verify the logs. Fail on any missing, duplicated or altered retained record. In the operator’s deploy steps run upgrade before admitting new code. `bin/backup` is the host-independent, fail-closed release hook. It must read explicit production credentials, take a consistent dump and confirm its private object and checksum before reporting success. Exercise it using isolated configuration before release.
- `checks/lint` runs Ruff, Ruff format, ESLint, pip-audit, npm audit, Gitleaks secret scanning with redaction and the two stack rule checks. `checks/types` runs strict mypy, strict TypeScript and OpenAPI client regeneration comparison. Pin tooling and run these checks on every change. Require zero high-severity security findings at release.
- Allan approved one temporary exception on 21 December 2026. Keep Pillow 13.0.0 and add only `--ignore-vuln CVE-2026-137940` to pip-audit in `checks/lint`. Document the ImageMath and photo format rationale in a single comment there. Remove the exception when Pillow ships a fixed release.
- Publish separate k6 and operational proof scripts for the PRD thresholds. Measure 1,000 viewers and 50 bids/s on one closing lot, bid p95 ≤500 ms, public and private display within one second, search p95 ≤1 second and page p95 ≤2 seconds. Record results and failures from the private dry run and public pilot, including restart, restore, email reconciliation and rollback proofs.

## Sources

The founder’s [technical design, 17 Dec 2026](../idea/tech-spec.md) supplies the Medium story count, runtime versions, close cadence, service choices and dated references below. Replica sizes, Complex story increments and pilot usage budgets are planning assumptions. Prices and plan allowances have not been independently refreshed.

- [Next.js, Project structure and organization](https://nextjs.org/docs/app/getting-started/project-structure), updated 21 Jul 2026 in the supplied bibliography. [FastAPI, Bigger Applications](https://fastapi.tiangolo.com/tutorial/bigger-applications/) and [WebSockets](https://fastapi.tiangolo.com/advanced/websockets/), accessed there 18 Dec 2026.
- [Procrastinate documentation](https://procrastinate.readthedocs.io/), accessed there 18 Dec 2026. PostgreSQL jobs and periodic work.
- [Postmark pricing](https://postmarkapp.com/pricing), [Cloudflare R2 pricing](https://www.cloudflare.com/developer-platform/products/r2/) and [Sentry pricing](https://sentry.io/pricing/), accessed there 17 Dec 2026. The Medium estimate includes $15 email. Complex adds $29 monitoring.
- [Stripe, Receive Stripe events in your webhook endpoint](https://docs.stripe.com/webhooks), accessed there 17 Dec 2026. Stripe test payments and public GitHub publication each cost $0 in this budget (estimate, no source for either price).
- [Approved product requirements](prd.md), [written design](../idea/mockup-spec.md), [sample lot](../idea/lotline-1268.json) and [approved mockup](mockup.html), project copies read 20 Dec 2026.
- Engineering layout, data model, stack lint settings and baseline commands follow the [founder’s Medium engineering design](../idea/tech-spec.md#engineering-medium), dated 17 Dec 2026. The build-only hosting direction, approved styling and acceptance criteria come from the [founder’s words](prd.md#founders-words), read 20 Dec 2026. Gitleaks implements the additional REQ-15 secret scan.
