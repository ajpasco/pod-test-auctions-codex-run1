# BUG-22: Name the Next.js route groups and admin path
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-2, REQ-11, REQ-12
Visible: no
Product: no
Files: docs/spec.md

## What

The code structure names route groups without their actual directories and omits the admin path.

## Expected result

List the route-group directories and the admin directory in the supplied layout so a builder can place new pages.

## Notes

[Medium engineering review](../.pod/reports/product-spec-check-20261220T153317Z.md)

The [engineering revision](../.pod/reports/product-spec-20261220T153609Z.md) in 2dedaf6 addresses this planning finding. Implementation and runtime checks remain future work.
