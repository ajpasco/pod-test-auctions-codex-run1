# BUG-35: Align validation errors with the published API contract
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: api/app/main.py, api/app/routers/, api/tests/, web/lib/api.generated.ts

## What

The feature routes advertise FastAPI's default validation body in the generated contract. Actual validation responses use Problem and discard the feature field names needed to associate errors with the form.

## Expected result

Publish the same validation body that the API returns on HTTP 422. Preserve the approved field identifiers, keep sensitive values out of errors, and check the generated client against the runtime response.

## Notes

[STR-1 first review](../.pod/reports/STR-1-review-20261220T174548Z.md)

The [second STR-1 review](../.pod/reports/STR-1-review-20261220T175446Z.md) verified the repair. Fixed in [STR-1](https://github.com/ajpasco/pod-test-auctions-codex/pull/4).
