# BUG-53: Test local email isolation with a Resend credential present
Severity: medium
Category: test
Status: fixed
Requirements: REQ-7, REQ-15
Visible: no
Product: no
Files: api/tests/test_delivery.py

## What

The isolation test only sets the old Postmark variable. It does not exercise the current hosted credential while running locally.

## Expected result

Set a dummy RESEND_API_KEY in the test and verify local delivery still uses the local sink without making an external request. Keep existing assertions and follow the test lock rules.

## Notes

[STR-3 fourth review](../.pod/reports/STR-3-review-20261220T190235Z.md)

Fixed in [STR-3](https://github.com/ajpasco/pod-test-auctions-codex/pull/8). See the [independent review](../.pod/reports/STR-3-review-20261220T221052Z.md) and [QA report](../.pod/reports/STR-3-qa-20261220T221245Z.md).
