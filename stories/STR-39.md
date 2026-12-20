# STR-39: Look up a bid receipt
Requirements: REQ-3, REQ-10, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/verify/, web/app/(account)/my-bids/, web/components/verify/ReceiptLookup.tsx, web/components/bid/MyBidRow.tsx, api/app/routers/receipts.py, api/app/log/receipts.py, api/app/sample_data/receipts.py, api/tests/test_receipt_lookup.py, web/e2e/receipt-lookup.spec.ts

## What

- A guest can paste a live or closed receipt and a bidder can also pick their own saved receipt from Verify. Validate 1–20 sequence digits, a hyphen and 12 hex characters, at most 33 characters.
- Keep the input with the empty, malformed or no-match message. On a match show entry number, recorded time, fingerprint check and the matching history.
- Keep live receipt results sealed and show time to close. Make the label and code readable and actionable at phone widths.

[Mockup](../docs/mockup.html#verify) · [receipt search](../docs/mockup.html#receipt-search) · [receipt empty](../docs/mockup.html#receipt-empty) · [receipt malformed](../docs/mockup.html#receipt-malformed) · [receipt unknown](../docs/mockup.html#receipt-unknown) · [live receipt](../docs/mockup.html#live-receipt) · [closed receipt](../docs/mockup.html#closed-receipt) · [public closed receipt](../docs/mockup.html#public-closed-receipt)

## Out of scope

Recomputing closed auction outcomes and outside records.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Paste a live or sold receipt or select a saved one | works | Open the matching entry and history with the recorded time and check result. |
| Empty, malformed or unknown receipt | fails properly | Show the applicable inline message and preserve the field value. |
| Same bidder accepted several bids including an immediate outbid | edge | Each receipt finds its original entry and the picker contains only that account’s receipts. |

## Notes

Needs STR-17, STR-18 and STR-20.

Use the receipt label and tap-target cases from [BUG-10](BUG-10.md) and [BUG-6](BUG-6.md).
