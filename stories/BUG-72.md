# BUG-72: Test disabling lost-auction mail
Severity: medium
Category: test
Status: fixed
Requirements: REQ-7, REQ-12, REQ-14
Visible: no
Product: no
Files: api/tests/test_preferences.py

## What

Only the enabled value is tested for lost-auction email. An unconditional send could pass the test.

## Expected result

Exercise both values and verify that the opt-out suppresses optional lost-auction messages without affecting required mail.

## Notes

See [STR-7 review](../.pod/reports/STR-7-review-20261221T142628Z.md).

Fixed in [STR-7](https://github.com/ajpasco/pod-test-auctions-codex/pull/24). See the [review](../.pod/reports/STR-7-review-20261221T153337Z.md) and [QA report](../.pod/reports/STR-7-qa-20261221T153631Z.md).
