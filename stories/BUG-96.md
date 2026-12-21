# BUG-96: Match the invitation address and hint weight
Severity: medium
Category: visual
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/components/admin/InviteForm.tsx

## What

The entered address and its hint look lighter than in the mockup.

## Expected result

Use the intended text weight for both the address and its hint on desktop and phone.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T151415Z.md).

The [invitation privacy QA](../.pod/reports/BUG-146-qa-20261221T205759Z.md) also observed this difference during the access batch recheck.
