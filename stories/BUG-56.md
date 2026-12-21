# BUG-56: Skip clock synchronization for an empty catalog
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/Catalog.tsx, web/e2e/browse.spec.ts

## What

A successful empty catalog still triggers a clock request. If that request fails, an error and a countdown retry control appear even though there are no lots to time.

## Expected result

Open an empty catalog with the clock service unavailable. Verify that no clock request is made and the empty result has no countdown error or retry control. Verify clock synchronization resumes when the catalog contains timed lots.

## Notes

[STR-8 fifth review](../.pod/reports/STR-8-review-20261220T191831Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
