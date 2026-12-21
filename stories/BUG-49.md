# BUG-49: Give the carousel tests a fresh live Rolex example
Severity: medium
Category: test
Status: fixed
Requirements: REQ-6, REQ-15
Visible: no
Product: no
Files: web/e2e/browse.spec.ts

## What

Both carousel tests depend on the sample Rolex remaining live. If setup takes 18 minutes after seeding, the API leaves the expired Rolex out of the catalog and both tests fail.

## Expected result

Give the two carousel tests a fresh deadline independent of setup time. Verify both pass when setup takes longer than the original 18 minutes. Preserve assertions for carousel behavior and delayed image loading under the locked test rules.

## Notes

[STR-8 second review](../.pod/reports/STR-8-review-20261220T184506Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
