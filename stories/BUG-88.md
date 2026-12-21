# BUG-88: Document worker compatibility during rollback
Severity: medium
Category: deploy
Workaround: Keep a worker that supports sealed invitations running with the original key during API and web rollback.
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: no
Product: no
Files: README.md, docs/runbooks/

## What

Rolling every component back to the preceding version leaves the older worker unable to deliver sealed invitations. The rollback instructions omit this dependency.

## Expected result

Document the order and the compatible worker requirement for outstanding sealed messages. Do not expose keys or include real credentials.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T150126Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
