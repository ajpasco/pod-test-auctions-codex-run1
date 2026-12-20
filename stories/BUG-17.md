# BUG-17: Explain the workloads and build estimates for Medium and Complex
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: docs/spec.md

## What

The first comparison gives concurrency figures without sizing the resources that support them. The Complex estimate came from a different back-end stack.

## Expected result

State the resource assumptions for both tiers, the load that exhausts each, and a story count for Complex based on FastAPI or a reason the earlier count still applies.

## Notes

[Architecture review](../.pod/reports/product-spec-check-20261220T151619Z.md)

The [independent recheck](../.pod/reports/product-spec-check-20261220T152043Z.md) confirmed the requested revisions in 9fb8eeb.
