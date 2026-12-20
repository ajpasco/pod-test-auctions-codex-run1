# BUG-27: Make OpenAPI regeneration work with the checkout's toolchain
Severity: high
Category: deploy
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: bin/openapi, tests/vectors/

## What

The documented OpenAPI regeneration command fails when setup installed uv only in the checkout's .pod/tools directory.

## Expected result

Run the documented regeneration command from a clean checkout with no system uv on PATH. It should use the checkout's toolchain and successfully generate the API contract.

## Notes

[STR-0 second review](../.pod/reports/STR-0-review-20261220T162438Z.md) identified the failure in bin/openapi.

The review rated this medium. The repository severity check requires at least high for the deploy category. Repair it before merging the production baseline.

The [third review](../.pod/reports/STR-0-review-20261220T163611Z.md) confirmed the OpenAPI toolchain repair in STR-0. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
