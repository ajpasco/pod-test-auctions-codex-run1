# BUG-79: Verify delivery with optional email choices enabled
Severity: medium
Category: test
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: no
Product: no
Files: api/tests/test_preferences.py

## What

Outbid, Ending Soon, Unsold and Payment Received assertions allow an implementation that suppresses all four messages.

## Expected result

Check that each enabled notification qualifies for delivery. Preserve the corresponding opt-out and required email checks.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T143518Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
