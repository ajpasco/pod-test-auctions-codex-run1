# STR-23: Recover live lot and bid review updates
Requirements: REQ-3, REQ-4, REQ-5, REQ-12, REQ-14, REQ-15
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/components/lots/, web/components/bid/, web/lib/live.ts, api/app/routers/live_lot.py, api/app/auctions/live.py, api/app/auctions/snapshots.py, api/app/accounts/socket_tickets.py, api/app/sample_data/live_lot.py, api/tests/test_live_lot.py, web/e2e/live-lot.spec.ts

## What

- Send revisioned public price, count, status and effective end across API replicas after commit. Send changed position only through a short-lived single-use lot-and-user ticket, with origin and session validity checks.
- Share lot, review and confirmation state through `web/lib/live.ts`. On gaps, listener loss or socket disconnect, label price, count, countdown and minimum as last seen and disable review and confirmation.
- Buffer newer events during authorized snapshot recovery, restore current position and terms and retain the draft. Require fresh review when the minimum or terms changed.

[Mockup](../docs/mockup.html#extended-live) · [reconnecting](../docs/mockup.html#reconnecting) · [bid recovered](../docs/mockup.html#bid-recovered) · [bid current review](../docs/mockup.html#bid-current-review) · [leica lead change](../docs/mockup.html#leica-lead-change)

## Out of scope

Live list subscriptions and high-load proof execution.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Accept a late bid across replicas | works | Detail, countdown and the affected bidder’s position update within one second. |
| Permission revoked or listener connection drops | fails properly | The private subscription closes when revoked. Disconnected clients show Reconnecting with disabled actions. |
| Revision arrives during snapshot recovery | edge | The latest state wins and fresh review retains the draft, then successful confirmation shows the real result and receipt. |

## Notes

Needs STR-18, STR-19 and STR-22.

Cover receipt-after-recovery and single reconnect step from [BUG-12](BUG-12.md) and [BUG-10](BUG-10.md).
