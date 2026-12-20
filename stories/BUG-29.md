# BUG-29: Keep the test database fixture off the existing Lotline port
Severity: medium
Category: test
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: tests/vectors/baseline-regressions.test.mjs

## What

With the permitted base port 54321 the test chooses port 54329 for a second database. That port is already reserved for the founder's separate Lotline instance. The test can fail even when both checkouts are otherwise isolated.

## Expected result

Use a Docker-assigned port for the disposable fixture. Confirm the regression passes when the base port is 54321 without touching the existing Lotline project or database. Preserve all setup, isolation and data retention assertions.

## Notes

The [fourth STR-0 review](../.pod/reports/STR-0-review-20261220T164315Z.md) flagged this port collision. Follow the locked test change rules when correcting the fixture.

The [fifth review](../.pod/reports/STR-0-review-20261220T165132Z.md) confirmed that Docker now chooses the existing-instance fixture's port. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2). BUG-30 covers the other checkout in the same test.
