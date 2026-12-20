# BUG-18: Show the limits and evidence for estimated service costs
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-8, REQ-10, REQ-15
Visible: no
Product: no
Files: docs/spec.md

## What

The first comparison does not quantify the storage and monitoring allowances or identify the test payment and publication prices as unsourced estimates.

## Expected result

Label Stripe and GitHub costs as unsourced estimates. Give explicit R2 and Sentry usage assumptions for the pilot and identify any unverified limits.

## Notes

[Architecture review](../.pod/reports/product-spec-check-20261220T151619Z.md)

The [independent recheck](../.pod/reports/product-spec-check-20261220T152043Z.md) confirmed the requested revisions in 9fb8eeb.
