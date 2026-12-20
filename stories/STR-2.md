# STR-2: Sign in and sign out
Requirements: REQ-1, REQ-12, REQ-14, REQ-15
Visible: yes
Product: yes
Files: web/app/(account)/sign-in/, web/lib/session.ts, web/components/auth/, api/app/routers/sessions.py, api/app/accounts/sessions.py, api/app/dependencies.py, api/app/sample_data/sessions.py, api/tests/test_sessions.py, web/e2e/session.spec.ts

## What

- Sign in with email and password. Keep field-specific error copy and preserve entries on failure.
- Issue a revocable 30-day opaque session with secure cookie and CSRF checks. Sign-out revokes it, clears private client state and returns to Browse.
- Return a bidder who signed in from a lot to that same lot and retain bidding intent. Enforce the per-email five-in-15-minutes pause across replicas.

[Mockup](../docs/mockup.html#sign-in) · [sign in paused](../docs/mockup.html#sign-in-paused) · [visitor lot](../docs/mockup.html#visitor-lot)

## Out of scope

Invite registration, reset and provider delivery.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Confirmed account signs in from a live lot | works | The account returns to that same lot and sign-out returns to Browse with the session revoked. |
| Malformed input or wrong password | fails properly | Show the matching message and create no authenticated session. |
| Five failures in 15 minutes or a 30-day-old session | edge | Pause that email for 15 minutes. Deny the expired session. |

## Notes

Needs STR-1.

Cover the working-app case from [BUG-14](BUG-14.md).
