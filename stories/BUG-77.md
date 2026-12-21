# BUG-77: Check the failed lot read and recovery in a browser
Severity: medium
Category: test
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: no
Product: no
Files: web/e2e/lot-detail.spec.ts

## What

Separate tests for a missing lot and an API error do not check the retry action in the browser.

## Expected result

Cause a temporary load failure. Check the error and retry action, then verify recovery on the same lot URL.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T142645Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
