# BUG-20: Cover live changes across all auction lists
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-5
Visible: no
Product: no
Files: docs/spec.md

## What

The design covers a lot page but does not explain how the catalog, Watchlist and My bids stay current.

## Expected result

Document which updates each screen receives, how it recovers missed changes and how the one-second target is measured.

## Notes

[Medium engineering review](../.pod/reports/product-spec-check-20261220T153317Z.md)

The [engineering revision](../.pod/reports/product-spec-20261220T153609Z.md) in 2dedaf6 addresses this planning finding. Implementation and runtime checks remain future work.
