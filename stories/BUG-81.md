# BUG-81: Distinguish invitation key mismatch from provider delivery uncertainty
Severity: medium
Category: deploy
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: no
Product: no
Files: api/app/notify/delivery.py, docs/runbooks/

## What

If the worker cannot decrypt an invitation, it can send operators to look for a provider receipt before a provider submission occurred.

## Expected result

Identify a decryption failure before attempting provider reconciliation. Document how to restore the matching key and retry safely without exposing the credential.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T143811Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
