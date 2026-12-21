# BUG-42: Repair older notification examples when reseeding
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-7, REQ-15
Visible: no
Product: no
Files: api/app/sample_data/notifications.py, api/tests/test_delivery.py

## What

Existing sample notification rows can have neither recipient nor body after a local upgrade. Reseeding leaves the missing fields unchanged and the worker repeatedly flags the examples for reconciliation.

## Expected result

Reseed an isolated database with the earlier notification samples. Verify that their missing fields are populated, that delivery can use the local sink and that the operation does not create duplicate messages or modify unrelated records.

## Notes

[STR-3-review report](../.pod/reports/STR-3-review-20261220T182553Z.md)

Fixed in [STR-3](https://github.com/ajpasco/pod-test-auctions-codex/pull/8). See the [independent review](../.pod/reports/STR-3-review-20261220T221052Z.md) and [QA report](../.pod/reports/STR-3-qa-20261220T221245Z.md).
