# BUG-76: Offer a retry when a lot cannot load the viewer account
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/LotDetails.tsx

## What

An account read failure hides the bidding entry point without a way to retry the read.

## Expected result

Let the viewer retry safely and restore the correct action for the verified account once the read succeeds.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T142645Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
