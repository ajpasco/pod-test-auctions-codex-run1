# BUG-21: Show reconciliation and publication reads in the architecture diagram
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-8, REQ-10
Visible: no
Product: no
Files: docs/spec.md

## What

The diagram omits payment reconciliation and reads of the existing public auction record.

## Expected result

Show the calls to Stripe for reconciliation and the publication worker reading a GitHub record to compare it with the expected fingerprint.

## Notes

[Medium engineering review](../.pod/reports/product-spec-check-20261220T153317Z.md)

The [engineering revision](../.pod/reports/product-spec-20261220T153609Z.md) in 2dedaf6 addresses this planning finding. Implementation and runtime checks remain future work.
