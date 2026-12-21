# BUG-90: Keep the account controls neutral while the session is unknown
Severity: low
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/components/lots/LotDetails.tsx

## What

A failed account lookup can show Sign out on both the lot and photo views even after the session expires.

## Expected result

Show neutral controls until a successful retry establishes the session. Check both signed-in and expired sessions in both headers.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T150014Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
