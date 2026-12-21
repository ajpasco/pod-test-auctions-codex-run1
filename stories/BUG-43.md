# BUG-43: Keep catalog countdowns anchored to server time
Severity: critical
Category: data
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/CatalogClock.tsx, web/e2e/browse.spec.ts

## What

A device set 20 minutes ahead marks the live 18-minute Rolex as ended after the browser takes over rendering.

## Expected result

Compute elapsed time relative to the server timestamp. Verify active and ended states with fast and slow device clocks and preserve the viewer's display time zone.

## Notes

[STR-8-review report](../.pod/reports/STR-8-review-20261220T182632Z.md)

[First STR-8 QA](../.pod/reports/STR-8-qa-20261220T182901Z.md) reproduced the incorrect data and classified this issue as critical. It blocked the first QA round.

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
