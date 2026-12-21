# BUG-47: Keep the carousel image and title on the same lot
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/, web/e2e/browse.spec.ts

## What

At phone width the previous featured image could stay visible under the next lot's title when the replacement image loaded slowly.

## Expected result

Delay loading the next image and change the featured item by keyboard and touch. Verify that the outgoing photograph is never shown as another lot's image.

## Notes

[STR-8-build report](../.pod/reports/STR-8-build-20261220T183511Z.md)

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
