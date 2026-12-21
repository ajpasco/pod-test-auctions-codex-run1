# BUG-58: Use the compact sign-in pause panel
Severity: medium
Category: visual
Requirements: REQ-1, REQ-12
Visible: yes
Product: yes
Files: web/components/auth/SignInForm.tsx, web/app/, web/e2e/session.spec.ts

## What

After five failed passwords the pause notice leaves the editable form visible beneath it. The approved mockup shows a compact pause panel.

## Expected result

Display the compact panel while the pause is active at 1280 and 390 pixels. Keep the pause duration, expiry and return to sign-in behavior intact.

## Notes

[STR-2 QA](../.pod/reports/STR-2-qa-20261220T191829Z.md) compares qa-sign-in-paused-390.png and qa-mockup-sign-in-paused-390.png.
