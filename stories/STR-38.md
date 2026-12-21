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

### Integrating the existing account navigation

While the batch sync is pending, the build work is limited to resolving and staging the conflict in `web/components/auth/AccountBar.tsx`. Both parents already have committed tests for their behavior. Combine the existing search, account, mobile menu and invitation controls with the admin navigation and fresh session checks on audit navigation and Back. Run the existing regression, lint and type checks on the resolution. Report results and leave the merge commit to the orchestrator. No new behavior, test edits or commits are part of this resolution.

Once the orchestrator has committed the sync, handle additional fixes in a separate tests-first build. Check that two invitations to the same address remain distinguishable and that the confirmation header matches the approved view. Verify two consecutive runs of the focused audit suite using the same seeded story database. Keep pagination fixtures isolated, all assertions intact and audit records immutable.
