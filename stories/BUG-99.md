# BUG-99: Check the Settings menu against enabled features
Severity: medium
Category: test
Requirements: REQ-7, REQ-12, REQ-14
Visible: no
Product: no
Files: web/e2e/preferences.spec.ts

## What

Five destinations are asserted absent unconditionally. When one of those destinations becomes available the locked assertion will fail even if Settings displays it correctly.

## Expected result

Check each destination against its actual enabled flag. Require active links when available and keep unavailable links hidden on Settings and confirmation. Follow the test lock and retain all privacy and recovery checks.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T153337Z.md).
