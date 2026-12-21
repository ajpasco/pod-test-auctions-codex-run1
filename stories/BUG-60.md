# BUG-60: Check sign-out after the browser request finishes
Severity: medium
Category: test
Status: fixed
Requirements: REQ-1, REQ-15
Visible: no
Product: no
Files: web/e2e/session.spec.ts

## What

The existing sign-out assertion ran before the pending request finished once during the STR-3 build. It passed on the synced baseline and final run.

## Expected result

Exercise sign-out with a delayed response and verify that the browser and server finish signing out. Wait for the expected result without weakening the checks for navigation, cookie removal, loss of private state and rejection of the old session. Follow the test lock rules.

## Notes

[STR-3 seventh build](../.pod/reports/STR-3-build-20261220T203755Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).

The [integration build](../.pod/reports/STR-8-build-20261221T023330Z.md) retained the disabled Sign out button and progress text until navigation finished. The original sign-in test passed unchanged.
