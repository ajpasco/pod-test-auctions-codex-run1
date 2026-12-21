# BUG-44: Reconcile sample auction card totals with their bid history
Severity: critical
Category: data
Status: fixed
Requirements: REQ-6, REQ-15
Visible: no
Product: no
Files: api/app/sample_data/catalog.py, api/tests/

## What

The Porsche example displays 47 bids and a price of $128,500 while the saved history contains only a $10,000 opening event.

## Expected result

Seed a valid history that produces the advertised price and bid count. Confirm the displayed totals agree with the accepted bids and retained log after reseeding.

## Notes

[STR-8-review report](../.pod/reports/STR-8-review-20261220T182632Z.md)

[First STR-8 QA](../.pod/reports/STR-8-qa-20261220T182901Z.md) reproduced the incorrect data and classified this issue as critical. It blocked the first QA round.

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
