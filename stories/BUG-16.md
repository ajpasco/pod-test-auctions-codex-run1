# BUG-16: Show Cancel directly on both eligible Hasselblad rows
Severity: medium
Category: visual
Status: open
Requirements: REQ-2
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Sofia can cancel from the edit screen, but her scheduled and zero-bid live listings show only View listing and Edit listing. Maya’s equivalent row already includes Cancel.

[Open the affected preview](../docs/mockup.html#seller-list).

## Expected result

Put Cancel on both eligible rows with confirmation and the correct public status after cancellation. Keep cancellation unavailable after a bid.

## Notes

The product check and visual check both identified the live case. The visual check also identified the scheduled case.

[Review and evidence](../.pod/reports/product-design-check-20261220T150425Z.md). Checked at 390 and 1280 pixels.

- [Scheduled Hasselblad](../.pod/screenshots/lotline.html#seller-list)
- [Live Hasselblad with no bids](../.pod/screenshots/lotline.html#seller-list-live)
