# STR-38: Review the admin audit log
Requirements: REQ-11, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/admin/audit/, web/components/admin/AuditLog.tsx, api/app/routers/admin_audit.py, api/app/accounts/admin_audit.py, api/app/sample_data/admin_audit.py, api/tests/test_admin_audit.py, web/e2e/admin-audit.spec.ts

## What

- Admins review an immutable audit trail with actor, target, action, time and applicable reason.
- Support invite, listing removal, suspension, restoration and rating removal entries. Use seeded entries for any independently built action.
- Show retry on read failure and keep the trail available only to admins.

[Mockup](../docs/mockup.html#admin-log)

## Out of scope

Audit edits and admin control over bids.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Admin opens the action log | works | Entries identify each completed action and confirmation context. |
| Ordinary user reads the log or an admin attempts mutation | fails properly | Deny the read as appropriate and reject update or delete of audit rows. |
| Two actions have the same timestamp | edge | Stable ordering displays both entries without dropping or repeating records. |

## Notes

Needs STR-4.
