# BUG-69: Avoid duplicate invitation sends on retry
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: api/app/accounts/invites.py, web/components/admin/InviteForm.tsx

## What

A lost response after a successful send can cause another invitation, email and audit entry on retry. It consumes another daily slot.

## Expected result

Retry the same submission after losing the response. Recover the original result without sending twice or consuming a second slot. Allow a distinct intentional submission.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T142519Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
