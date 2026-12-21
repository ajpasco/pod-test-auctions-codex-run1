# BUG-95: Reopen the invitation form from its header link
Severity: medium
Category: core-flow
Workaround: Select Send another invitation.
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/components/admin/InviteForm.tsx

## What

The Invite link on the confirmation screen refreshes the same route but leaves the confirmation in place.

## Expected result

Show the form again when an administrator selects Invite after a successful send. Do not send an additional email simply by navigating.

## Notes

See [STR-4 review](../.pod/reports/STR-4-review-20261221T151415Z.md).
