# STR-44: Measure load, restarts and release recovery
Requirements: REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-12, REQ-15
Visible: no
Product: no
Files: load/, docs/runbooks/release.md, docs/runbooks/monitoring.md, api/tests/test_close_recovery.py, web/e2e/close-recovery.spec.ts

## What

- Complete scoped k6 and operational scenarios for 200 bids from 50 accounts in the final second, 1,000 viewers with 50 bids/s, 100,000 seeded listings and pilot page loads.
- Correlate committed revisions to rendered catalog, Watchlist, My listings, My bids and detail across replicas, including private position and reconnect recovery. Measure page p95 ≤2s, bid p95 ≤500ms, search p95 ≤1s and display ≤1s.
- Rehearse an overlapping release, rolling restart and full outage at close, migration retention and a rollback to the previous SHA within ten minutes. Check continuous health, reads and bidding, preserved accepted bids, one close, order and required outcome messages.
- Prove a scrubbed test error alerts within five minutes, record heartbeat behavior and document monthly uptime measurement against 99.5%.

## Out of scope

Founder-run production deployment and the public pilot.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Run isolated load and rolling-release proofs | works | All applicable latency, liveness and data retention thresholds are measured with scripts and results. |
| Hold the closer down across the deadline or inject a bad release | fails properly | No bid is accepted at or after deadline. Close records once within one second of recovery and rollback meets the ten-minute target with bids intact. |
| Interrupt a subscribed client at a revised deadline near peak load | edge | The client refreshes the authoritative values and private position, with no missing accepted bid. |

## Notes

Needs STR-21, STR-23, STR-24, STR-25, STR-28 and STR-43.

Use the founder-approved isolated environment and runbook. Record observed failures alongside passing cases.
