# BUG-70: Exercise actual database contention at the daily invitation limit
Severity: medium
Category: test
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: no
Product: no
Files: api/tests/test_admin_invites.py

## What

Starting requests together can leave both database operations sequential, so a missing quota lock can escape detection.

## Expected result

Control the UTC date and force overlapping database activity around the limit. Verify that only one final slot can be consumed.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T142519Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
