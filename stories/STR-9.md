# STR-9: Inspect a lot and zoom photos
Requirements: REQ-2, REQ-6, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/app/(public)/browse/, web/components/catalog/LotCard.tsx, web/components/lots/, api/app/routers/lots.py, api/app/auctions/lot_views.py, api/app/sample_data/lots.py, api/tests/test_lots.py, web/e2e/lot-detail.spec.ts

## What

- Open the selected lot as a scrollable desktop overlay up to 970 px or a stacked phone view. Include its real seeded photos, zoom, description, public price and timing.
- Support direct public detail links with clear Scheduled, Live, Sold, Unsold or Cancelled status and preserve photos and zoom across states.
- Use visible focus, accessible labels, Escape and restore focus. On phone stack photo, bidding area and description in that order.

[Mockup](../docs/mockup.html#visitor-lot) · [featured porsche detail](../docs/mockup.html#featured-porsche-detail) · [lot photo](../docs/mockup.html#lot-photo) · [scheduled lot](../docs/mockup.html#scheduled-lot) · [cancelled lot](../docs/mockup.html#cancelled-lot)

## Out of scope

Bid acceptance, settlement presentation, watch action and history wiring.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Open and zoom a lot from a card | works | The selected lot and photos match. Close returns focus to the card. |
| Missing or failed lot read | fails properly | Show appropriate unavailable or retry state. |
| Widths 740 and 741 px, keyboard and reduced motion | edge | The stack and overlay follow their breakpoints, with reachable controls and no forced animation. |

## Notes

Needs STR-8.

Use the detail and control checks from [BUG-6](BUG-6.md), [BUG-9](BUG-9.md) and [BUG-11](BUG-11.md) where the PRD requires them.
