# STR-7: Manage email preferences
Requirements: REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/settings/, web/components/account/EmailPreferences.tsx, api/app/routers/preferences.py, api/app/accounts/preferences.py, api/app/notify/preferences.py, api/app/sample_data/preferences.py, api/tests/test_preferences.py, web/e2e/preferences.spec.ts

## What

- A signed-in account sees its own settings and can save choices for outbid, ending soon, lost, unsold and payment received emails.
- Keep the draft on timeout or error and load saved preferences on return.
- Make the required message types clear and keep the existing sign-out path available.

[Mockup](../docs/mockup.html#settings) · [settings saved](../docs/mockup.html#settings-saved) · [sofia settings](../docs/mockup.html#sofia-settings)

## Out of scope

Account deletion and individual message triggers.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Save and reload settings | works | The account’s optional choices persist and are used by delivery eligibility. |
| Another account’s settings are requested | fails properly | Deny the read or write without exposing private values. |
| Opt-out list includes a required message | edge | The required message remains enabled. |

## Notes

Needs STR-2 and STR-3.
