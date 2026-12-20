# STR-33: Open a public account profile
Requirements: REQ-8, REQ-9, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/profiles/, web/app/(account)/orders/, web/components/orders/, web/components/profiles/, api/app/routers/profiles.py, api/app/accounts/profiles.py, api/app/sample_data/profiles.py, api/tests/test_public_profiles.py, web/e2e/public-profile.spec.ts

## What

- Open a display name’s public profile as a visitor. Show the current unpaid count and an empty ratings state for profiles without visible ratings.
- Link an unpaid order to the matching buyer’s public profile.
- Use an explicit public response model with no private account data or order references.

[Mockup](../docs/mockup.html#public-profile) · [profile empty](../docs/mockup.html#profile-empty) · [maya public profile](../docs/mockup.html#maya-public-profile) · [order expired](../docs/mockup.html#order-expired)

## Out of scope

Submitting, displaying or moderating ratings.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Open the buyer profile from an unpaid order | works | The displayed buyer and current unpaid count match. |
| Private profile fields are requested as a visitor | fails properly | The public response contains display name and public aggregates only. |
| Delayed timely payment is reconciled | edge | The current unpaid count falls once, including on replay. |

## Notes

Needs STR-29 and STR-32.
