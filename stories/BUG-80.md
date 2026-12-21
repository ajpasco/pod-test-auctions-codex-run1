# BUG-80: Keep the same invitation retry when only capitalization changes
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/components/admin/InviteForm.tsx

## What

After losing a response, changing the case of the same email address produces a new submission ID. This can send a second invitation and use another quota slot.

## Expected result

Use the same submission identifier for a retry to the same normalized recipient, including case changes. A distinct deliberate send should remain possible.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T143811Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
