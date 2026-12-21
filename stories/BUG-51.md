# BUG-51: Remove expired sign-in attempts in bounded groups
Severity: high
Status: fixed
Category: deploy
Requirements: REQ-1, REQ-15
Visible: no
Product: no
Files: api/app/accounts/sessions.py, api/tests/

## What

An expired failed sign-in attempt remains in storage until another failure uses the same email address. One-time failures accumulate indefinitely.

## Expected result

Expire old attempts in bounded groups even if the same email address never appears again. Verify that current attempts remain effective for sign-in limits, including during cleanup.

## Notes

[STR-2 third review](../.pod/reports/STR-2-review-20261220T185428Z.md)

The project severity check requires at least high severity for this category.

The [fifth STR-2 review](../.pod/reports/STR-2-review-20261220T191635Z.md) verified the repair. Fixed in [STR-2](https://github.com/ajpasco/pod-test-auctions-codex/pull/6).
