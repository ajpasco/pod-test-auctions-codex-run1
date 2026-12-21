# BUG-45: Give the urgency test a stable deadline
Severity: medium
Category: test
Status: fixed
Requirements: REQ-6, REQ-15
Visible: no
Product: no
Files: web/e2e/browse.spec.ts, api/app/sample_data/catalog.py

## What

When setup and browser build take more than 14 minutes, the seeded Hasselblad example expires before the urgency assertion executes.

## Expected result

Provide a deterministic deadline relative to the test clock and exercise delayed startup. Keep the same urgency assertions and follow the locked test change process.

## Notes

[STR-8-review report](../.pod/reports/STR-8-review-20261220T182632Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
