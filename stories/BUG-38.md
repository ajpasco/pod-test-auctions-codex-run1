# BUG-38: Seed an order eligible for checkout
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-8, REQ-15
Visible: no
Product: no
Files: api/app/sample_data/, api/tests/

## What

The only sample order has already been paid. Checkout cannot be exercised using the sample data.

## Expected result

Keep the paid example and add a distinct, eligible unpaid order that has time remaining for checkout. Use an isolated sample auction, preserve the one-order-per-auction constraint and avoid calling payment providers. Verify that reseeding preserves these examples.

## Notes

[STR-1 second review](../.pod/reports/STR-1-review-20261220T175446Z.md)

The [third STR-1 review](../.pod/reports/STR-1-review-20261220T180321Z.md) confirmed this repair. Fixed in [STR-1](https://github.com/ajpasco/pod-test-auctions-codex/pull/4).
