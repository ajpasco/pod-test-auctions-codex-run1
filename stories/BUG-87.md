# BUG-87: Match the spacing of the settings actions
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/components/account/

## What

Save preferences and Sign out are 16 pixels apart on desktop and phone.

## Expected result

Use the approved 8 pixel gap at both sizes. Keep both actions reachable and visually distinct.

## Notes

See [STR-7 qa](../.pod/reports/STR-7-qa-20261221T145637Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
