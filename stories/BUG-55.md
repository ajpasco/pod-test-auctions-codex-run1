# BUG-55: Keep one accessible Browse link in the root navigation
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/lib/features.ts, web/app/, web/e2e/

## What

Enabling the catalog adds a second Browse link to the root navigation. The extra link falls below the 44-pixel mobile tap target.

## Expected result

Check navigation on a 390-pixel phone viewport and at desktop width. Verify the root navigation offers one Browse link, that its tap target is at least 44 pixels high on mobile and that it takes visitors to the catalog.

## Notes

[STR-8 fourth review](../.pod/reports/STR-8-review-20261220T190444Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
