# STR-20: See auction positions in My bids
Requirements: REQ-3, REQ-5, REQ-10, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/my-bids/, web/components/bid/MyBidRow.tsx, api/app/routers/my_bids.py, api/app/auctions/my_bids.py, api/app/sample_data/my_bids.py, api/tests/test_my_bids.py, web/e2e/my-bids.spec.ts

## What

- Show every auction the account entered and link to the same lot. Label Leading, Outbid, Won, Lost or Cancelled from the current authoritative state.
- Show live private position and maximum only to that bidder. Provide an empty-state link to Browse.
- Load current rows when arriving from a lot or an email, including a lot whose lead has changed.

[Mockup](../docs/mockup.html#my-bids) · [my bids empty](../docs/mockup.html#my-bids-empty) · [my bids after close](../docs/mockup.html#my-bids-after-close)

## Out of scope

Live list subscriptions and saved receipt selection.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Reopen My bids after visiting an outbid lot | works | The row remains Outbid at the same public price and links back to the matching lot. |
| Guest or another account requests private bid rows | fails properly | Deny access without private values. |
| Account entered an auction that later sold or was cancelled | edge | The affected row remains listed with the correct outcome. |

## Notes

Needs STR-2 and STR-18.

Cover the stale outbid row from [BUG-13](BUG-13.md).
