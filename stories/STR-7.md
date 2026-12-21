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

### Privacy decision for the account-switch test

The existing second matrix row and REQ-14 AC3 govern a confirmed account switch. The original account’s email and choices must disappear from view. Draft retention means the original account can recover the draft after signing back in. It never entitles the other account to see it.

The locked assertion in `web/e2e/preferences.spec.ts` that requires the original checkbox to remain readable after the server confirms a mismatch contradicts that rule. Correct that assertion through the test-change process. Verify the old identity and preferences are hidden, the newly signed-in account’s data is unchanged, and only the original verified account can recover and save its draft. Preserve the denial, timeout, ordinary error and retry checks. Independent review must rule on the change.

The navigation rule from STR-1 still applies on both Settings screens. Show only enabled destinations. Keep the checks for enabled navigation, stalled saves and cached document restoration.
