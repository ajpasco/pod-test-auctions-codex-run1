# STR-14: Follow My listings
Requirements: REQ-2, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(sell)/my-listings/, web/components/sell/ListingRow.tsx, api/app/routers/seller_listings.py, api/app/auctions/seller_listings.py, api/app/sample_data/seller_listings.py, api/tests/test_seller_listings.py, web/e2e/my-listings.spec.ts

## What

- Sellers see only their own lots and each row’s single lifecycle status, public price and bid count. Link public lot, history and order once their slices enable those routes.
- Show scheduled, live and completed records. Start a listing from the empty state.
- Reserve the same row location for eligible edits and cancellation, and let sellers read full titles on phone and desktop.

[Mockup](../docs/mockup.html#seller-list) · [seller list live](../docs/mockup.html#seller-list-live) · [seller list empty](../docs/mockup.html#seller-list-empty) · [seller live](../docs/mockup.html#seller-live)

## Out of scope

Edit and cancel actions, order detail and live list subscriptions.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Seller opens My listings after publishing | works | The lot and status match the public detail. |
| Another seller’s private rows are requested | fails properly | Return only authorized data. |
| Account has both a scheduled and closed lot with long titles | edge | Show correct status and accessible full titles without overlapping row controls. |

## Notes

Needs STR-2, STR-9 and STR-13.

Use the seller row and title coverage from [BUG-11](BUG-11.md).
