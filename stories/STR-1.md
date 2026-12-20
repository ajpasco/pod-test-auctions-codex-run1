# STR-1: Lay out feature routes and schema
Requirements: REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15
Visible: no
Product: no
Files: web/app/, web/components/, web/lib/, web/e2e/, api/app/, api/alembic/, api/tests/, tests/vectors/, bin/setup, bin/seed, checks/test

## What

- Create the full reversible domain schema and indexes from the approved Medium design, including users, auth tokens, invites, sessions, limits, settings, listings, photos, auctions, bidder links, bids, seals, log entries, watches, notifications, orders, provider events and sessions, ratings, admin actions, published fingerprints, worker heartbeat and durable jobs.
- Install per-feature API route modules, worker task entry points, Next.js route and menu entries, per-feature sample data modules and generated client operations. Use stable route names and public/private DTO boundaries for the approved slices.
- Keep feature links hidden until enabled. Stubbed routes and worker operations refuse requests without domain side effects. Seed valid isolated fixtures by feature so builders can try each slice with its actual dependencies.
- Enforce database invariants for canonical sequence, immutable log and audit rows, unique orders, bids and receipts, ratings, watches, notifications, publication and payment events. Wire retained-record checks for migrations as those tables arrive.

## Out of scope

Product behavior, provider calls and public navigation to stubbed features.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Build and migrate an empty checkout | works | All schema and indexes apply and the route/menu/client registry identifies each feature. |
| Invoke a stub directly | fails properly | The response refuses the action without domain writes or outgoing delivery. |
| Upgrade, downgrade and re-upgrade with supported fixture records | edge | Retained records and public evidence match the original snapshot and log/audit rows reject mutation. |

## Notes

Needs STR-0.

Use CI tests for stable route/contract registration and data invariants. Keep stub-only checks out of the locked suite where enabling a feature would invalidate them. Register per-feature seed modules and routes now so subsequent slices can fill them in place.
