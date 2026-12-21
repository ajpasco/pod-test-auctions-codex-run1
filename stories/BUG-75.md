# BUG-75: Show progress while opening a lot
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/catalog/LotCard.tsx, web/components/catalog/

## What

The card and featured links give no feedback during a pending lot read.

## Expected result

Provide a visible and accessible loading indication until the selected lot or an error appears.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T142645Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
