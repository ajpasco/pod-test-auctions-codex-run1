# BUG-74: Restore focus to the link that opened the lot
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/LotDialog.tsx

## What

Tabbing while a lot loads can change which element receives focus when the dialog closes.

## Expected result

Remember the activating link before navigation. Test delayed loading, intervening keyboard focus changes and focus after dismissal.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T142645Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
