# FastAPI, Python and PostgreSQL

Apply the [Medium engineering design](../docs/spec.md#engineering-medium) and the [founder’s framework and tooling choices](../idea/tech-spec.md#code-structure) to the API and worker.

## Layers and contracts

1. Under `api/app/`, `main.py` assembles routers and `dependencies.py` supplies sessions, ownership, CSRF and admin checks. Name modules and functions in snake_case and models in PascalCase. Resource routers validate Pydantic inputs, call domain functions and return explicit public or private response models. Keep billing, eligibility and price arithmetic in their domain packages.
2. Put listing, bid, timing and close transitions in `auctions/`, commitments and append-only entries in `log/`, account decisions in `accounts/`, checkout and provider events in `payments/` and delivery in `notify/`. Keep SQLAlchemy models and engine configuration in `db/`. Use async sessions in endpoints. Decode images and perform external delivery in workers.
3. Require a current session and enforce ownership for private actions. Gate admin routers with `require_admin`. Check the viewer's permission again when serving private snapshots or socket updates. Verify the provider signature over the raw payment webhook body before recording events. Read environment variables only in `app/settings.py`.
4. Catch named exceptions and return a defined status, code and field when applicable. Raise unexpected errors to the scrubbed central handler. Record request IDs. Exclude personal fields, tokens and bid contents from logs.

## Transactions and durability

- Store money in BIGINT columns ending in `_cents` and UTC instants in timestamptz. Call the database clock after locking the auction. Route listing edits, cancellations, bid acceptance and closes through their respective domain functions using the same lot lock. Recheck authorization, version, effective end and eligibility in the transaction. Preserve the original accepted outcome on an identical retry.
- Commit bid/close entries, revisions, applicable orders and durable work together. Only send PostgreSQL notifications for committed changes. Restrict private material to bidder-authorized reads. Prevent UPDATE and DELETE on public log entries and admin audit rows using database triggers. Represent a reveal or correction as a new allowed event.
- Give every task durable identity and idempotent effects. Claim pending work transactionally. Reconcile unknown external results before retry. Keep close scans independent of other job latency. Enqueue email via notification rows. Enforce uniqueness for orders, receipts within a submission, delivery and payment events as specified in the data model.
- Introduce schema changes in new Alembic revisions with working upgrades and downgrades. Expand first, migrate data and contract only after the previous binary has stopped using the old shape. Preserve accepted bids throughout.

## Reviewer checks

- Trace calls from each async HTTP or WebSocket endpoint through its dependencies and domain functions. Blocking I/O, synchronous database or provider calls, sleeps and CPU-heavy image processing are prohibited on the event loop. Use async drivers for request-time I/O and queue image conversion and delivery for workers.
- Inspect router responsibilities, public and private response fields, access checks, log redaction, lock order, transaction boundaries, idempotency and task recovery against the Medium design. For migrations, inspect downgrade data retention and compatibility with the previous release. The automated checks below cover specific patterns and execution paths.

## Enforced by CI

- Ruff `check` enables `S`, `B`, `ASYNC` and `DTZ` in addition to core lint rules. Run `ruff format --check`, `mypy --strict app` and `pip-audit` (fail on known vulnerabilities).
- `bin/rules` enumerates files with `git ls-files --cached --others --exclude-standard`. Reject non-BigInteger money columns in models/migrations, Python wall-clock reads in `app/auctions/`, direct environment access outside settings, mail-provider imports in routers, and bare or generic exception catches in application modules. Flag SQL/ORM updates or deletes targeting immutable log or audit records.
- pytest integration checks reject mutations at the database, exercise duplicate deliveries and simultaneous auction transitions, and assert public/private API contracts. CI applies, reverses and reapplies Alembic migrations against real PostgreSQL. Run Gitleaks with redaction on changes.
