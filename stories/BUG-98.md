# BUG-98: Use the intended invitation email typography
Severity: low
Category: visual
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: api/app/notify/templates/invite.py

## What

The test email uses the system font where the mockup shows Geist.

## Expected result

Use Geist where available and a legible fallback in mail clients without it. Keep the verified heading wrap and accessible invitation action.

## Notes

See [STR-4 qa](../.pod/reports/STR-4-qa-20261221T151929Z.md).
