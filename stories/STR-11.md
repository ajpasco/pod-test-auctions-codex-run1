# STR-11: Watch and unwatch lots
Requirements: REQ-6, REQ-7, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/watchlist/, web/app/(public)/browse/, web/app/(public)/lots/, web/components/catalog/, web/components/lots/, web/components/watch/, api/app/routers/watches.py, api/app/auctions/watches.py, api/app/auctions/catalog.py, api/app/sample_data/watches.py, api/tests/test_watches.py, web/e2e/watchlist.spec.ts

## What

- Watch or unwatch a lot from its card, featured slot or detail with the same pressed state, filled heart and no reload or unwanted detail opening.
- Open the account’s own Watchlist and retain watch state across reload, view changes and pages.
- Link an empty list back to Browse.

[Mockup](../docs/mockup.html#watchlist) · [watchlist empty](../docs/mockup.html#watchlist-empty) · [bidder browse](../docs/mockup.html#bidder-browse) · [bid](../docs/mockup.html#bid)

## Out of scope

Ending reminders and live display updates.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Toggle from a card and open the same detail | works | Featured, card, detail and Watchlist agree and the state persists across reload. |
| Signed-out or cross-account watch write | fails properly | Refuse the write without changing watch state. |
| Retry or rapidly toggle from another view | edge | One row per account and lot, with the last confirmed state shown. |

## Notes

Needs STR-2, STR-9 and STR-10.

Check tap targets and card spacing against [BUG-6](BUG-6.md) and [BUG-8](BUG-8.md).

Step 6 integrates STR-6, then STR-11, then STR-12. Each story starts from the same base. Keep one usable Alembic head on the current branch. At each integration, join or sequence the revisions present after syncing the earlier work, then verify the combined upgrade before merging. STR-12 integrates the draft revision last. Keep unrelated story branches separate until their turn.
