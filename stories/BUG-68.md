# BUG-68: Distinguish the invitation limit alert from navigation announcements
Severity: medium
Category: test
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: no
Product: no
Files: web/e2e/admin-invite.spec.ts

## What

The initial assertion also matched the framework route announcer.

## Expected result

Verify the exact invitation limit alert within the main content and confirm the recipient value is retained. Keep the navigation announcement accessible.

## Notes

See [STR-4 build](../.pod/reports/STR-4-build-20261221T141659Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
