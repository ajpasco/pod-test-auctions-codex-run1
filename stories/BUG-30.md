# BUG-30: Isolate the fresh checkout's database port in the setup test
Severity: medium
Category: test
Status: fixed
Requirements: REQ-15
Visible: no
Product: no
Files: tests/vectors/baseline-regressions.test.mjs

## What

At POD_PORT=54323 the fresh checkout still selects reserved port 54329 and cannot run setup when the existing Lotline database is active.

## Expected result

Let Docker assign an available port to the fresh checkout's disposable database. Test this base port without touching the existing project. Preserve setup, migration, isolation and retention checks and follow the locked test change process.

## Notes

[STR-0 fifth review](../.pod/reports/STR-0-review-20261220T165132Z.md) identified the second collision after the other fixture was corrected in BUG-29.

Reproduced by [STR-0 first QA](../.pod/reports/STR-0-qa-20261220T165334Z.md).

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) verified the corrected behavior. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
