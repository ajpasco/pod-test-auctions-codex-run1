# STR-28: Send auction outcome emails
Requirements: REQ-4, REQ-7, REQ-8, REQ-12
Visible: yes
Product: yes
Files: api/app/jobs/outcome_email.py, api/app/notify/outcomes.py, api/app/notify/templates/outcomes.py, api/app/sample_data/outcome_mail.py, api/tests/test_outcome_email.py

## What

- Queue required won and sold emails for the winner and seller of a sold lot using the committed order link.
- Send optional lost and unsold notices to the applicable recipients using the affected lot link.
- Deliver from the committed close events using the durable queue and saved preferences.

[Mockup](../docs/mockup.html#email-won) · [email lost](../docs/mockup.html#email-lost) · [email sold](../docs/mockup.html#email-sold) · [email unsold](../docs/mockup.html#email-unsold)

## Out of scope

Checkout links issued by the payment provider and payment state emails.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| A sale closes | works | Winner and seller receive required messages with the same committed order ID. Eligible losing bidders get their lot link. |
| Opt-out for lost or unsold | fails properly | Suppress that optional email while required won/sold remain enabled. |
| Closer restarts or outcome work replays | edge | Exactly one applicable email per recipient and no order link for an unsold lot. |

## Notes

Needs STR-3, STR-7 and STR-21.
