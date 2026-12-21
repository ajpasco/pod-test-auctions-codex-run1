# BUG-57: Match the sign-in field hint weight
Severity: medium
Category: visual
Requirements: REQ-1, REQ-12
Visible: yes
Product: yes
Files: web/components/auth/SignInForm.tsx, web/app/

## What

At 1280 and 390 pixels the field hints use weight 400. The approved mockup uses 650.

## Expected result

Show the hints at weight 650 on both widths. Verify that the form, messages and hint spacing still fit after a failed sign-in.

## Notes

[STR-2 QA](../.pod/reports/STR-2-qa-20261220T191829Z.md) compares qa-sign-in-390.png and qa-mockup-sign-in-390.png.

[Development startup QA](../.pod/reports/BUG-158-qa-20261221T212338Z.md) confirmed the hint weight at both widths.
