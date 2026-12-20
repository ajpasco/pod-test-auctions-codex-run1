# STR-26: Send an outbid email that opens the affected lot
Requirements: REQ-3, REQ-5, REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: api/app/auctions/bid.py, api/app/notify/outbid.py, api/app/notify/templates/outbid.py, api/app/sample_data/outbid_mail.py, api/tests/test_outbid_email.py, web/e2e/outbid-link.spec.ts

## What

- Queue an optional outbid email when a competing bid takes the recipient’s lead. Use the lot’s durable event and deduplicate recipients.
- Open the same lot at the current price and position, with a link to the matching public history containing the competing bid.
- Apply preferences and omit other bidders’ private details.

[Mockup](../docs/mockup.html#email-outbid) · [leica lead change](../docs/mockup.html#leica-lead-change) · [leica lead change log](../docs/mockup.html#leica-lead-change-log)

## Out of scope

Ending soon and outcome emails.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Competing bid takes the lead | works | The prior leader receives one email and lands on the correct outbid lot with the competing entry in history. |
| Recipient opted out or the leader raised without changing who leads | fails properly | No outbid email is sent. |
| Event or provider notification retries | edge | One accepted email per eligible recipient, with My bids reflecting the current price. |

## Notes

Needs STR-3, STR-7, STR-17, STR-18 and STR-20.

Use the same-lot and position checks from [BUG-12](BUG-12.md) and [BUG-13](BUG-13.md).
