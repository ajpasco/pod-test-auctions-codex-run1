# STR-25: Keep My bids positions live
Requirements: REQ-3, REQ-5, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/my-bids/, web/components/bid/MyBidRow.tsx, web/lib/live.ts, api/app/routers/live_lot.py, api/app/auctions/snapshots.py, api/tests/test_live_my_bids.py, web/e2e/live-my-bids.spec.ts

## What

- Subscribe My bids rows to the displayed lots and the authorized account’s private position. Update public price, count and end with the current position within one second.
- On reconnect, recover the authorized rows and preserve the lot and private view. Update membership and closed outcomes from current snapshots.
- Remove subscriptions after page changes and clear private state on sign-out or expiry.

[Mockup](../docs/mockup.html#my-bids) · [my bids after close](../docs/mockup.html#my-bids-after-close) · [leica lead change](../docs/mockup.html#leica-lead-change)

## Out of scope

Email delivery and cross-tab synchronization of bid drafts.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| A competing bid takes the lead while My bids is open | works | The row and same-lot detail agree on Outbid and the current price within one second. |
| Another account receives the public update | fails properly | It receives no private bidder position or maximum. |
| Reconnect during an extended close | edge | Refresh the countdown and position, then render Won or Lost when closed. |

## Notes

Needs STR-20 and STR-23.

Cover [BUG-13](BUG-13.md).
