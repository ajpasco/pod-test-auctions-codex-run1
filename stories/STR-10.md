# STR-10: Search, filter and sort auctions
Requirements: REQ-6, REQ-12, REQ-13
Visible: yes
Product: yes
Files: web/app/(public)/browse/, web/components/catalog/, api/app/routers/catalog.py, api/app/auctions/catalog.py, api/app/auctions/search.py, api/app/sample_data/search.py, api/tests/test_search.py, web/e2e/search.spec.ts

## What

- Find lots by title, description, category, lot number or supplied public location using optional text and category. Filter by USD price bounds and Live, Ending soon, Scheduled or Closed.
- Keep the four views available with collapsed filters at 390 px. Support all five sorts, indexed results, stable 24-item pagination and Clear filters.
- Keep the current search on validation failure. Show the empty message and omit featured placement on search and closed views.

[Mockup](../docs/mockup.html#search-results) · [empty results](../docs/mockup.html#empty-results) · [ending soon](../docs/mockup.html#ending-soon) · [scheduled](../docs/mockup.html#scheduled) · [closed catalog](../docs/mockup.html#closed-catalog) · [price bounds error](../docs/mockup.html#price-bounds-error)

## Out of scope

Search load execution and watched-state storage.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Search, sort and page results | works | Only matching lots appear in the chosen order with distinct pages. |
| Overlong query, invalid price or reversed bounds | fails properly | Show the specific field error and preserve inputs. |
| Ending soon boundary and 390 px with collapsed filters | edge | Use the one-hour limit and keep all four view choices and first lot names and prices visible. |

## Notes

Needs STR-8.

Use the persistent controls and error alignment checks from [BUG-8](BUG-8.md).
