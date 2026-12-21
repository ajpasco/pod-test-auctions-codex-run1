# BUG-61: Explain a failed Browse account read and provide retry
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-1, REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/Catalog.tsx, web/e2e/browse.spec.ts

## What

If Browse fails to read account information, it hides Sign out even though the session remains valid. The visitor receives no explanation or retry.

## Expected result

Keep the session valid and simulate an account read failure. Verify that the page explains the problem, offers retry and restores the account and sign-out controls when the retry succeeds.

## Notes

[STR-8 seventh review](../.pod/reports/STR-8-review-20261220T223240Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
