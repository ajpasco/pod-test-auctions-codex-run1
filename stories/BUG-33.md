# BUG-33: Isolate the port used in the web logging test
Severity: medium
Category: test
Requirements: REQ-15
Visible: no
Product: no
Files: web/e2e/web-error-logging.spec.ts

## What

Choosing a base port of 54322 puts the web error logging fixture on 54329, which is reserved for the founder's existing Lotline database.

## Expected result

Allocate a free ephemeral port for the logging fixture. Validate that base port 54322 works without touching the existing Lotline project or database. Preserve the error redaction checks and follow the locked test change rules.

## Notes

[STR-0 sixth review](../.pod/reports/STR-0-review-20261220T170445Z.md)

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) reproduced this defect.
