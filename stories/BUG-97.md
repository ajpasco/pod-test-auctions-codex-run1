# BUG-97: Restore the invitation form top spacing
Severity: low
Category: visual
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/components/admin/InviteForm.tsx

## What

The form has no top inset at the tested desktop and phone widths.

## Expected result

Match the 16 pixel inset shown in the approved form at both widths.

## Notes

See [STR-4 qa](../.pod/reports/STR-4-qa-20261221T151929Z.md).

The [invitation privacy QA](../.pod/reports/BUG-146-qa-20261221T205759Z.md) also observed this difference during the access batch recheck.
