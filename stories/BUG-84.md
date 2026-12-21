# BUG-84: Return focus to the photo zoom control after Safari pointer activation
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/LotGallery.tsx

## What

A Safari pointer click can leave focus on the previous control. Dismissing the zoom dialog then restores focus to that unrelated control.

## Expected result

Restore focus to the activating Zoom photo control on dismissal after pointer and keyboard activation.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T144440Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
