# BUG-83: Preserve photo magnification in short desktop windows
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/lot.module.css

## What

In a 1280 by 400 window, zoom can shrink the first wide sample lot photo from about 479 to 416 pixels wide.

## Expected result

Make the enlarged photo view scrollable so zoom increases detail even in a short viewport. Keep close and keyboard controls reachable.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T144440Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
