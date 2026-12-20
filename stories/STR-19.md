# STR-19: Raise an existing maximum
Requirements: REQ-3, REQ-5, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/components/bid/, api/app/routers/bids.py, api/app/auctions/bid.py, api/app/sample_data/bid_raise.py, api/tests/test_bid_raise.py, web/e2e/bid-raise.spec.ts

## What

- Open Raise maximum from the bidder’s current lot. Show the latest price, count, end, time left and their previous accepted maximum.
- Keep the entered increase on Edit or stale review. Confirm explicitly with the updated minimum and terms.
- Show a new receipt and current position for an accepted increase, including after an extension or competing bid.

[Mockup](../docs/mockup.html#extended-raise) · [extended raise review](../docs/mockup.html#extended-raise-review) · [outbid raise review](../docs/mockup.html#outbid-raise-review) · [leica lead change review](../docs/mockup.html#leica-lead-change-review)

## Out of scope

Bid withdrawal, lowering and synchronization of private drafts across tabs.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Leader raises their maximum | works | The price stays unchanged when the rule requires it and the accepted increase has a new receipt. |
| Attempt to lower or repeat the old maximum | fails properly | Refuse with the applicable minimum and leave the old maximum unchanged. |
| Raise after a competing bid close to end | edge | Use refreshed terms and extend if accepted in the final two minutes. |

## Notes

Needs STR-18.

Cover the competing-bid result from [BUG-12](BUG-12.md).
