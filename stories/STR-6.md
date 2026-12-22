# STR-6: Reset a forgotten password
Requirements: REQ-1, REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/reset/, web/components/auth/ResetForm.tsx, api/app/routers/password_reset.py, api/app/accounts/password_reset.py, api/app/notify/templates/reset_password.py, api/app/sample_data/password_reset.py, api/tests/test_password_reset.py, web/e2e/password-reset.spec.ts

## What

- Request reset using the approved email validation and the same confirmation message for existing and unknown addresses.
- Send the required one-use reset link, expiring in one hour. Require matching passwords and preserve the form on validation errors.
- After reset, prompt the account holder to sign in with the new password.

[Mockup](../docs/mockup.html#reset-request) · [reset sent](../docs/mockup.html#reset-sent) · [reset field error](../docs/mockup.html#reset-field-error) · [reset invalid](../docs/mockup.html#reset-invalid) · [reset new](../docs/mockup.html#reset-new) · [email reset](../docs/mockup.html#email-reset)

## Out of scope

Profile editing.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Existing account requests and completes reset | works | The correct email delivers a link and the new password signs in. |
| Invalid, used or expired token | fails properly | Show the unavailable-link message and leave the password unchanged. |
| Reset requested for an unknown account | edge | The response matches the existing-account confirmation and sends no mail. |

## Notes

Needs STR-2, STR-3 and STR-5.

The STR-1 navigation rule applies to Reset and its signed-out menu at both widths. Show only enabled destinations. “Verify a bid” becomes available with the receipt lookup in STR-39. Check all enabled links against the mockup at this stage and check the Verify link when that destination is enabled.
