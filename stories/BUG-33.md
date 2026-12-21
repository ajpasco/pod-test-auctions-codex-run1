# BUG-33: Isolate the ports used by web logging and Browse retry tests
Severity: medium
Category: test
Requirements: REQ-15
Visible: no
Product: no
Files: web/e2e/web-error-logging.spec.ts, web/e2e/browse.spec.ts

## What

Choosing a base port of 54322 puts the web error logging fixture on 54329, which is reserved for the founder's existing Lotline database. With base ports 54320 and 54321 the Browse retry fixtures can also select 54329.

## Expected result

Allocate isolated ports for the logging and retry fixtures, excluding 54329. Verify port selection for base ports 54320, 54321 and 54322 without binding or connecting to the reserved port or touching the existing Lotline project. Preserve the error redaction, timeout and retry assertions and follow the locked test change rules.

## Notes

[STR-0 sixth review](../.pod/reports/STR-0-review-20261220T170445Z.md)

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) reproduced this defect.

The [foundation batch review](../.pod/reports/foundation-batch-review-20261221T025138Z.md) identified both Browse retry ports.
