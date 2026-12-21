# BUG-31: Correct the setup test's port description
Severity: low
Category: prd
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: README.md

## What

The README still describes a fixture at an offset of eight from the base port. Docker now assigns its port.

## Expected result

Describe Docker's port assignment for the disposable existing-instance fixture. Verify the instructions agree with the setup test, including the fresh checkout after BUG-30.

## Notes

[STR-0 fifth review](../.pod/reports/STR-0-review-20261220T165132Z.md) identified this documentation discrepancy.

Reproduced by [STR-0 first QA](../.pod/reports/STR-0-qa-20261220T165334Z.md).

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) verified the corrected behavior. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
