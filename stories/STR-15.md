# STR-15: Edit a listing before the first bid
Requirements: REQ-2, REQ-3, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(sell)/my-listings/, web/components/sell/ListingForm.tsx, web/components/sell/ListingRow.tsx, api/app/routers/listing_edit.py, api/app/auctions/edit.py, api/app/sample_data/listing_edit.py, api/tests/test_listing_edit.py, web/e2e/listing-edit.spec.ts

## What

- Open the current listing fields from an eligible seller row and reuse the same field and photo rules.
- Save revisions for the seller’s own scheduled or live lot before its first accepted bid. Subsequent public reads and bid review use the updated terms.
- Lock the lot and recheck ownership, eligible status and bid count before save. Show the required lock message when a bid has committed.

[Mockup](../docs/mockup.html#seller-edit) · [seller list live](../docs/mockup.html#seller-list-live)

## Out of scope

Cancelling a listing and editing after a bid.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Seller revises a zero-bid listing | works | My listings and public detail read the new fields and revision. |
| A bid already exists or a different account attempts the edit | fails properly | The action is refused with the appropriate authorization or bid lock outcome. |
| Seller saves first while a bidder holds the old review | edge | The changed revision is visible and a later confirmation must use fresh terms. |

## Notes

Needs STR-12, STR-13 and STR-14.
