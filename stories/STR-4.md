# STR-4: Send admin invitations
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/app/admin/invite/, web/components/admin/InviteForm.tsx, api/app/routers/admin_invites.py, api/app/accounts/invites.py, api/app/accounts/admin_audit.py, api/app/notify/templates/invite.py, api/app/sample_data/invites.py, api/tests/test_admin_invites.py, web/e2e/admin-invite.spec.ts

## What

- An admin enters an email and receives an invitation confirmation with the applicable validation or daily-limit message.
- Create a seven-day, single-use invited-email token with a stored hash. Queue the required invitation email and append the audit entry in the same transaction.
- Apply server-side admin access and a per-admin daily limit across replicas.

[Mockup](../docs/mockup.html#admin-invite) · [admin invited](../docs/mockup.html#admin-invited) · [admin invite limit](../docs/mockup.html#admin-invite-limit) · [email invite](../docs/mockup.html#email-invite)

## Out of scope

Invite redemption and the audit list view.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Admin sends a valid invite | works | One invite, required email with its own link and audit entry exist. |
| Non-admin or malformed email | fails properly | Refuse the request with no invite or email. |
| Two attempts contend for the twentieth slot | edge | Exactly one succeeds and the other sees the limit message. |

## Notes

Needs STR-2 and STR-3.
