# BUG-8: Keep search and auction filters consistent
Severity: low
Category: visual
Status: open
Requirements: REQ-6
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Search, filters and status links disappear across visitor views. The search form dominates a single result. Empty and price-error states displace nearby fields. The watchlist uses narrow cards on desktop.

[Open the affected preview](../docs/mockup.html#search-results).

## Expected result

Keep the same search and status tools across views. Align controls, group Clear filters with the form, and give results and watched lots room for names and prices.

## Notes

[Review and evidence](../.pod/reports/product-design-check-20261220T061032Z.md). Check at 390 and 1280 pixels.

Give catalog search a persistent label alongside its placeholder. [Follow-up review](../.pod/reports/product-prd-check-20261220T144100Z.md).

Keep control spacing consistent when price fields show errors and when results are empty. [Latest visual review](../.pod/reports/product-design-check-20261220T150425Z.md).
