# STR-16: Cancel an eligible listing
Requirements: REQ-2, REQ-10, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(sell)/my-listings/, web/components/sell/ListingRow.tsx, web/components/sell/CancelListing.tsx, api/app/routers/listing_cancel.py, api/app/auctions/cancel.py, api/app/log/cancellation.py, api/app/sample_data/listing_cancel.py, api/tests/test_listing_cancel.py, web/e2e/listing-cancel.spec.ts

## What

- Show Cancel directly on the seller’s scheduled and zero-bid live rows. Confirmation names the lot.
- Recheck eligibility under the lot lock. Commit the cancellation, public log entry and applicable publication job together.
- Remove the lot from active results and retain the direct public Cancelled record.

[Mockup](../docs/mockup.html#seller-list) · [seller list live](../docs/mockup.html#seller-list-live) · [seller cancel](../docs/mockup.html#seller-cancel) · [hasselblad cancelled](../docs/mockup.html#hasselblad-cancelled)

## Out of scope

Admin cancellation after a bid and external publication delivery.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Cancel an eligible scheduled or live lot | works | The named confirmation succeeds and the matching direct page says Cancelled. |
| A bid wins the shared lock race | fails properly | Return the required bid lock message with no cancellation. |
| Retry the same confirmed cancellation | edge | The lot has one cancellation record and remains absent from active results. |

## Notes

Needs STR-13 and STR-14.

Cover both eligible rows from [BUG-16](BUG-16.md).
