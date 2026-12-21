# BUG-85: Exercise private settings restoration from the browser cache
Severity: medium
Category: test
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: no
Product: no
Files: web/e2e/preferences.spec.ts

## What

Ordinary history tests run with Chromium’s back-forward cache disabled. They do not exercise the cached-document hide and reload behavior on their own.

## Expected result

Check the cache lifecycle directly in automation. Verify private content stays hidden until session revalidation after a restored navigation.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T145130Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
