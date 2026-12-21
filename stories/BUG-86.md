# BUG-86: Test the deadline for a stalled preferences save
Severity: medium
Category: test
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: no
Product: no
Files: web/e2e/preferences.spec.ts

## What

An immediate failed response verifies retry handling but cannot detect removal of the ten-second deadline.

## Expected result

Stall a save until the deadline and check the retry message, enabled save button and retained choices. Keep immediate failure coverage.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T145130Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
