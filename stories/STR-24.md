# STR-24: Keep catalog, Watchlist and My listings live
Requirements: REQ-2, REQ-5, REQ-6, REQ-7, REQ-12, REQ-13
Visible: yes
Product: yes
Files: web/app/(public)/browse/, web/app/(account)/watchlist/, web/app/(sell)/my-listings/, web/components/catalog/, web/components/watch/, web/components/sell/ListingRow.tsx, web/lib/live.ts, web/e2e/live-lists.spec.ts

## What

- Subscribe each tab to the current page’s displayed lot IDs, including featured lots. Share state with open detail and remove unused subscriptions as pages or filters change.
- Apply price, count, status and end together. Refresh membership or ordering when the new revision changes the current query.
- Mark affected values last seen and recover automatically on a revision gap or disconnect.

[Mockup](../docs/mockup.html#browse) · [bidder browse](../docs/mockup.html#bidder-browse) · [watchlist](../docs/mockup.html#watchlist) · [seller list live](../docs/mockup.html#seller-list-live)

## Out of scope

Private position updates in My bids.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Bid extends a lot shown on all three lists | works | Every displayed price, count and effective end changes within one second. |
| List client loses its stream | fails properly | The list marks last-seen values, then recovers the authoritative data. |
| A close moves a lot out of its filtered page | edge | Requery membership without showing duplicates or losing watch state. |

## Notes

Needs STR-10, STR-11, STR-14 and STR-23.
