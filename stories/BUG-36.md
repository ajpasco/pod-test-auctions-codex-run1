# BUG-36: Confirm sample bidders before their bids
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-3
Visible: no
Product: no
Files: api/app/sample_data/, api/tests/

## What

Newly seeded bidders have confirmation timestamps later than their accepted historical bids. The sample data describes behavior that the bidding rules disallow.

## Expected result

On a new isolated database, create and confirm the sample accounts before the earliest accepted bid for each bidder. Preserve stable, verifiable sample histories when the same feature is seeded again.

## Notes

[STR-1 first review](../.pod/reports/STR-1-review-20261220T174548Z.md)

The [second STR-1 review](../.pod/reports/STR-1-review-20261220T175446Z.md) verified the repair. Fixed in [STR-1](https://github.com/ajpasco/pod-test-auctions-codex/pull/4).
