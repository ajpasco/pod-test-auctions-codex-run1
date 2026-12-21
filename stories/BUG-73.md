# BUG-73: Magnify wide photos on phones
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/lot.module.css

## What

At 390 pixels wide, the wide sample image occupies 366 by 146 pixels in both the normal and zoom views.

## Expected result

Enlarging the image should reveal finer detail while preserving its proportions and providing a usable close action.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T142645Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
