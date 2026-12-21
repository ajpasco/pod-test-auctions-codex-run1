# BUG-37: Reserve the planned account and admin routes
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-14
Visible: no
Product: no
Files: web/app/, web/lib/features.ts, web/e2e/

## What

The feature registry omits /join, /reset, /admin/invite and /admin/audit. These are the paths assigned to joining by invite, password reset, admin invitations and the admin audit log.

## Expected result

Provide the planned paths for STR-5, STR-6, STR-4 and STR-38. Keep unfinished features out of navigation and verify that requests refuse without changing data until enabled.

## Notes

[STR-1 second review](../.pod/reports/STR-1-review-20261220T175446Z.md)

The [third STR-1 review](../.pod/reports/STR-1-review-20261220T180321Z.md) confirmed this repair. Fixed in [STR-1](https://github.com/ajpasco/pod-test-auctions-codex/pull/4).
