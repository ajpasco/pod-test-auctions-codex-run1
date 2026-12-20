# BUG-24: Verify record retention across migration tests and document uv setup
Severity: medium
Category: test
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: docs/spec.md

## What

The first story’s baseline does not specify how to set up uv or prove that retained records survive the migration round trip.

## Expected result

Document uv setup or explain the alternative. Require comparison of retained bids and related records across upgrades and downgrades.

## Notes

[Medium engineering review](../.pod/reports/product-spec-check-20261220T153317Z.md)

The [engineering revision](../.pod/reports/product-spec-20261220T153609Z.md) in 2dedaf6 addresses this planning finding. Implementation and runtime checks remain future work.
