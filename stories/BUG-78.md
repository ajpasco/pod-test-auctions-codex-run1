# BUG-78: Explain how to recover from an expired preferences session
Severity: medium
Category: core-flow
Workaround: Sign back into the same account in another tab, then retry.
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/components/account/EmailPreferences.tsx

## What

A save after session expiry offers only a generic retry. A retry alone cannot renew the session.

## Expected result

Prompt for sign-in and keep the unsaved choices associated with the same account. A different account must not inherit the draft.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T143518Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
