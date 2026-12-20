# STR-27: Send one ending-soon reminder
Requirements: REQ-4, REQ-7, REQ-13
Visible: yes
Product: yes
Files: api/app/jobs/ending_reminders.py, api/app/notify/reminders.py, api/app/notify/templates/ending_soon.py, api/app/sample_data/ending_reminders.py, api/tests/test_ending_reminders.py

## What

- Notify opted-in watchers or bidders once when an active lot has an hour or less remaining.
- Use the effective end and link to the current lot. Deduplicate accounts that both watched and bid.
- Skip ineligible and already-closed lots.

[Mockup](../docs/mockup.html#email-ending)

## Out of scope

Outbid, close and payment messages.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| User watches a lot as it enters the final hour | works | One reminder links to the lot. |
| User opted out or lot was cancelled before selection | fails properly | No reminder is queued. |
| The same account watched and bid or the job retries | edge | The account receives one message, including if the effective end changes. |

## Notes

Needs STR-3, STR-7, STR-11 and STR-18.
