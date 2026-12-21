# BUG-39: Serve the original placeholders referenced by sample listings
Severity: medium
Category: prd
Requirements: REQ-2, REQ-6, REQ-12
Visible: yes
Product: no
Files: bin/design, api/app/sample_data/listings.py, tests/vectors/

## What

The sample listing photos use paths under /design/placeholders/. Standard web setup copies the approved CSS, font and license but leaves out the placeholder files, so browsers cannot load those sample photos.

## Expected result

From a clean checkout, verify that each seeded photo path serves the intended local placeholder image after standard setup and build. Use only the original offline artwork in docs/design/placeholders. Keep withdrawn site files and external requests out of the build.

## Notes

[STR-1 third review](../.pod/reports/STR-1-review-20261220T180321Z.md)

Reproduced by [STR-1 first QA](../.pod/reports/STR-1-qa-20261220T180610Z.md).
