# BUG-54: Retry the catalog clock request after failure
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/CatalogClock.tsx, web/lib/api.ts, web/e2e/browse.spec.ts

## What

One failed clock request leaves the catalog without countdowns or urgency badges until a page reload.

## Expected result

Simulate an unavailable clock followed by a reliable response. Show the deadline while time is uncertain, provide a retry and restore accurate live countdowns, urgency badges and ended states without reloading the page.

## Notes

[STR-8 fourth review](../.pod/reports/STR-8-review-20261220T190444Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
