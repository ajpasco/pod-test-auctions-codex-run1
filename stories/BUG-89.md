# BUG-89: Report temporary unavailability on a pool checkout timeout
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: no
Product: yes
Files: api/app/routers/auctions.py

## What

A timed-out database connection checkout produces a generic 500 response when requesting lot details.

## Expected result

Return the same 503 database_unavailable response as other database interruptions. Exercise the timeout and a successful retry.

## Notes

See [STR-9 review](../.pod/reports/STR-9-review-20261221T150014Z.md).

Fixed in [STR-9](https://github.com/ajpasco/pod-test-auctions-codex/pull/25). See the [review](../.pod/reports/STR-9-review-20261221T155251Z.md) and [QA report](../.pod/reports/STR-9-qa-20261221T155627Z.md).
