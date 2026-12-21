# BUG-82: Keep lot retry tests off development server ports
Severity: medium
Category: test
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: no
Product: no
Files: web/e2e/lot-detail.spec.ts

## What

The browser retry test can fail to bind when the developer is running the local app on the documented web and API ports.

## Expected result

Use isolated test ports without contacting other services. Verify the retry test can run with both development ports occupied and exclude reserved port 54329.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T144440Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
