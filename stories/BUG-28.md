# BUG-28: Run the stack rules with the checkout's toolchain
Severity: medium
Category: test
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: bin/rules, tests/vectors/

## What

Directly running the project rules command fails when setup installed uv only in the checkout's .pod/tools directory.

## Expected result

Run the documented rules checks directly after setup on a machine without a system copy of uv. Verify that both checks run with the shared toolchain.

## Notes

[STR-0 third review](../.pod/reports/STR-0-review-20261220T163611Z.md) identified the setup dependency in bin/rules.

The [fourth review](../.pod/reports/STR-0-review-20261220T164315Z.md) confirmed the rules command uses the checkout's toolchain. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
