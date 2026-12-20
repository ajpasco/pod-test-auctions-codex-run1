# STR-8: Browse auction cards and featured lots
Requirements: REQ-6, REQ-12, REQ-13
Visible: yes
Product: yes
Files: web/app/(public)/page.tsx, web/app/(public)/browse/, web/components/catalog/, api/app/routers/catalog.py, api/app/auctions/catalog.py, api/app/sample_data/catalog.py, api/tests/test_catalog.py, web/e2e/browse.spec.ts

## What

- Visitors and signed-in users open an Ending soonest catalog. Show up to 24 cards per page with the correct lot photo, price, count and time.
- Show the manual featured carousel on the unfiltered live catalog, with the approved continuous desktop image, phone stacking and an accessible red urgency badge below 15 minutes.
- Use 4/3/2 columns at the specified widths, viewer-zone and USD formatting, visible next and previous controls, and retry on read failure.

[Mockup](../docs/mockup.html#browse) · [bidder browse](../docs/mockup.html#bidder-browse) · [catalog page 2](../docs/mockup.html#catalog-page-2) · [featured rolex](../docs/mockup.html#featured-rolex) · [read failure](../docs/mockup.html#read-failure)

## Out of scope

Search and additional views, watch actions and live subscriptions.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Open a populated live catalog and change featured slide | works | Each card and featured slot carries the selected lot’s own image and data. |
| Catalog read fails | fails properly | Display the retry message and recover on retry. |
| Equal deadlines and viewport changes | edge | Consecutive pages remain distinct via the lot-ID tiebreaker. Columns break at 961, 741 and 740 px and the feature stacks at 670 px. |

## Notes

Needs STR-1.
