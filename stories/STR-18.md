# STR-18: Set and confirm a maximum bid
Requirements: REQ-2, REQ-3, REQ-4, REQ-5, REQ-10, REQ-12, REQ-13, REQ-14, REQ-15
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/components/lots/, web/components/bid/, api/app/routers/bids.py, api/app/auctions/bid.py, api/app/auctions/price.py, api/app/auctions/timing.py, api/app/log/commitments.py, api/app/log/receipts.py, api/app/sample_data/bids.py, tests/vectors/pricing.json, tests/vectors/receipts.json, api/tests/test_bids.py, web/e2e/bid.spec.ts

## What

- Enter and review an eligible positive USD maximum on the same lot. Apply cent precision, ceiling, starting minimum and increment bands. Show lot, public price, time, private maximum and one-step controls, keeping Review bid reachable at 390 × 844.
- On confirmation check account, auction lock, database time, seller exclusion, 20 bids/minute, revision and bidder minimum. Stale review preserves the draft and shows the current price, count, end, minimum and time for explicit reconfirmation.
- Compare each bidder’s highest accepted maximum, earlier tie acceptance and the runner-up increment capped by the leader. One bidder pays the starting price. Extend to two minutes after every accepted bid with two minutes or less remaining.
- Commit bid, sealed entry, extension, receipt, outcome, revision and durable events together. Show copyable receipt, public price, private maximum, position and extension after confirmed acceptance. Retry the identical submission with its stored outcome. Block a changed payload using the same submission ID.

[Mockup](../docs/mockup.html#bid) · [bid invalid](../docs/mockup.html#bid-invalid) · [bid review](../docs/mockup.html#bid-review) · [bid current review](../docs/mockup.html#bid-current-review) · [bid pending](../docs/mockup.html#bid-pending) · [bid failed](../docs/mockup.html#bid-failed) · [bid ended](../docs/mockup.html#bid-ended) · [bid accepted](../docs/mockup.html#bid-accepted) · [bid outbid](../docs/mockup.html#bid-outbid)

## Out of scope

Close worker, streaming and My bids.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Review and confirm an eligible bid on each sample lot | works | The same lot receives one bid and displays the confirmed result and matching receipt, including immediate outbid. |
| Own-lot, unconfirmed, suspended, over-limit, stale or ended bid | fails properly | Refuse without receipt. Stale review returns fresh terms and retains the maximum. |
| Tie, price band boundaries and two-minute boundary under concurrent submissions | edge | The earlier tie wins, the price follows the runner-up rule, accepted bids at exactly two minutes extend and bids at the effective end are refused. |
| Response is lost after commit | edge | Same submission ID recovers the identical price, position, extension and receipt. |

## Notes

Needs STR-5, STR-9, STR-13, STR-15, STR-16 and STR-17.

Include the recovered/minimum-changed confirmation outcome from [BUG-12](BUG-12.md). Use shared format/receipt vectors and the lot lock for contention checks.
