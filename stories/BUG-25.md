# BUG-25: Restore the FastAPI rule against blocking async endpoints
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-5, REQ-15
Visible: no
Product: no
Files: rules/fastapi.md

## What

The backend rules do not carry forward the founder’s restriction on blocking calls in async endpoints or clearly distinguish checks that need reviewer inspection.

## Expected result

Prohibit blocking calls in async endpoints as in the supplied design. Identify the checks a reviewer performs and those enforced automatically.

## Notes

[Medium engineering review](../.pod/reports/product-spec-check-20261220T153317Z.md)

The [engineering revision](../.pod/reports/product-spec-20261220T153609Z.md) in 2dedaf6 addresses this planning finding. Implementation and runtime checks remain future work.
