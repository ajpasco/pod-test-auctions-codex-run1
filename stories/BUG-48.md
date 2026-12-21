# BUG-48: Hide account links until their pages work
Severity: medium
Status: fixed
Category: prd
Requirements: REQ-1
Visible: yes
Product: yes
Files: web/components/auth/AccountBar.tsx, web/components/auth/SignInForm.tsx, web/e2e/

## What

The account bar offers verification and the sign-in form offers password recovery. Both links currently take users to a 404 page.

## Expected result

While the routes are stubs, hide the links on desktop and phone as required by STR-1. Confirm that users can still sign in, return to the same lot and sign out. Provide each link once its destination works.

## Notes

[STR-2 second review](../.pod/reports/STR-2-review-20261220T184501Z.md)

The [fifth STR-2 review](../.pod/reports/STR-2-review-20261220T191635Z.md) verified the repair. Fixed in [STR-2](https://github.com/ajpasco/pod-test-auctions-codex/pull/6).
