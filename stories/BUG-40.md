# BUG-40: Keep a checkout example available after reseeding
Severity: medium
Category: prd
Requirements: REQ-8, REQ-15
Visible: no
Product: no
Files: api/app/sample_data/payments.py, api/app/sample_data/auctions.py, api/tests/

## What

The fresh payments sample includes an eligible order, but the seed command preserves its original deadline on subsequent runs. Once the deadline has less than the required checkout window left, the example no longer works.

## Expected result

Reseed an isolated sample database more than 47 hours after the initial seed. Verify that an eligible unpaid checkout example is available without dropping the database, extending existing order deadlines, changing paid records or contacting a payment provider.

## Notes

[STR-1 third review](../.pod/reports/STR-1-review-20261220T180321Z.md). BUG-38 covers an initial payments seed.

Reproduced by [STR-1 first QA](../.pod/reports/STR-1-qa-20261220T180610Z.md).
