# STR-5: Join from an invite and confirm email
Requirements: REQ-1, REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/join/, web/app/(account)/confirm-email/, web/components/auth/RegistrationForm.tsx, api/app/routers/registration.py, api/app/accounts/registration.py, api/app/accounts/tokens.py, api/app/accounts/bootstrap_admin.py, api/app/notify/templates/confirm_email.py, api/app/sample_data/registration.py, api/tests/test_registration.py, web/e2e/join.spec.ts, docs/runbooks/first-admin.md

## What

- Open the invitation, enter a unique display name, invited email and matching 12–128-character passwords. Preserve input and show the PRD field messages.
- Consume the valid invite once, store the password with pwdlib/Argon2 and queue the required email confirmation.
- Follow confirmation to signed-in Browse. Show the required confirmation message when an unconfirmed user attempts to bid or sell.
- Document founder-operated first-admin initialization for the configured `ADMIN_EMAIL`, using a one-time invitation and confirmed email so the first production invitation can be sent without loading sample data.

[Mockup](../docs/mockup.html#sign-up) · [sign up error](../docs/mockup.html#sign-up-error) · [invite invalid](../docs/mockup.html#invite-invalid) · [confirm email](../docs/mockup.html#confirm-email) · [email confirm](../docs/mockup.html#email-confirm)

## Out of scope

Password reset and account deletion.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Invited user completes both links | works | The account is created once with unreadable password storage, then lands signed in on Browse with confirmed eligibility. |
| Invalid, used or expired invite or mismatched fields | fails properly | Show the applicable error and keep the invite unconsumed on field validation failure. |
| Two requests redeem the same invite together | edge | At most one user and one confirmation email are created. |
| Initialize the first admin with an empty environment and retry | edge | Only the configured and confirmed account can become the initial admin. The retry creates no second account or grant. |

## Notes

Needs STR-2, STR-3 and STR-4.
