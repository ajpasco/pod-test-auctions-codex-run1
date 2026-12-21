# BUG-94: Hide settings links until their destinations work
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/settings/page.tsx

## What

Settings and confirmation display disabled links to features that the product has not enabled.

## Expected result

Show enabled destinations in the header and menu. Keep inactive links hidden until they become available under STR-1.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T150823Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
