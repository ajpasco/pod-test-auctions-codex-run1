# BUG-50: Isolate marketplace sign-in for local checkouts
Severity: medium
Status: fixed
Category: core-flow
Workaround: Use a separate browser profile for each local checkout.
Requirements: REQ-1, REQ-15
Visible: yes
Product: no
Files: api/app/dependencies.py, api/app/routers/sessions.py, api/tests/, web/e2e/

## What

Two local checkouts running on different ports of the same host share a marketplace cookie name. Signing in to one replaces the other checkout's session cookie, and the other checkout presents the user as signed out.

## Expected result

Use a single browser profile with two isolated local checkouts on separate ports. Sign in to both and sign out of one. Verify the other stays signed in and hosted cookie protections remain intact.

## Notes

[STR-2 third review](../.pod/reports/STR-2-review-20261220T185428Z.md)

The [fifth STR-2 review](../.pod/reports/STR-2-review-20261220T191635Z.md) verified the repair. Fixed in [STR-2](https://github.com/ajpasco/pod-test-auctions-codex/pull/6).
