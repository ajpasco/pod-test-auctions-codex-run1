# BUG-71: Preserve the account identifier through the preferences proxy
Severity: medium
Category: core-flow
Workaround: Use the Account settings page.
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/lib/api.ts

## What

The proxy drops the X-Settings-Account header on reads, preventing clients from saving through that proxy.

## Expected result

Read preferences through the proxy and use the returned identifier to save. A changed account must still cause rejection.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T142628Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
