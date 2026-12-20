# STR-17: Read public bid history and download the log
Requirements: REQ-2, REQ-10, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/components/lots/, web/components/history/, api/app/routers/public_logs.py, api/app/log/public_views.py, api/app/sample_data/public_logs.py, api/tests/test_public_logs.py, web/e2e/public-history.spec.ts

## What

- Read the matching lot history from its bid count or Bid history control. Sellers use the same public history.
- Show auction-scoped pseudonyms and timestamps, newest first for viewing and canonical sequence for JSON downloads.
- Use the same public payload for guest, seller and bidder reads. Keep live and cancelled entries sealed. Show sold reveals as recorded. Return to the same auction with the current viewer’s permissions.

[Mockup](../docs/mockup.html#live-log) · [leica extended live log](../docs/mockup.html#leica-extended-live-log) · [closed log](../docs/mockup.html#closed-log) · [cancelled log](../docs/mockup.html#cancelled-log) · [leica lead change log](../docs/mockup.html#leica-lead-change-log)

## Out of scope

Receipt lookup, independent verification and outside publication.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Open and export a sold lot’s log | works | The view and export refer to the same log, with sold reveals and canonical export order. |
| Guest or seller opens live and cancelled history/JSON | fails properly | Private maximums, salts, emails and user IDs are absent. |
| Guest and bidder return from the same history | edge | Each goes to the matching lot. Only the authorized bidder can see their own private view. |

## Notes

Needs STR-9 and STR-13.

Cover title, history and public return cases from [BUG-9](BUG-9.md) and [BUG-15](BUG-15.md).
