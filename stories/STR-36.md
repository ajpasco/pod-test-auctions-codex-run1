# STR-36: Suspend and restore accounts
Requirements: REQ-1, REQ-2, REQ-3, REQ-11, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/admin/accounts/, web/components/admin/AccountRestriction.tsx, web/components/auth/, api/app/routers/admin_accounts.py, api/app/accounts/moderation.py, api/app/dependencies.py, api/app/sample_data/admin_accounts.py, api/tests/test_admin_accounts.py, web/e2e/admin-account.spec.ts

## What

- An admin finds an account, confirms suspension or restoration and gets the result. Append the action to the audit log.
- Show the account its suspension status and prevent bidding or selling server-side while suspended. Respect admission transaction ordering.
- Existing bids and orders remain valid. Restore allows eligible actions again.

[Mockup](../docs/mockup.html#admin-suspend) · [admin restore](../docs/mockup.html#admin-restore) · [suspended](../docs/mockup.html#suspended)

## Out of scope

Editing existing bids, payment adjudication and deleting an account.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Admin suspends then restores an account | works | Bidding and selling switch eligibility while existing activity remains valid. |
| Non-admin attempts the action | fails properly | Refuse without changing account status or appending an action. |
| Suspension competes with a bid or new listing | edge | The shared account guard determines which operation commits first. Accepted prior records remain intact. |

## Notes

Needs STR-4, STR-13 and STR-18.

Cover the restriction message from [BUG-10](BUG-10.md).
