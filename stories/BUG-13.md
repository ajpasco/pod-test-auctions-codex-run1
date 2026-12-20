# BUG-13: Keep My bids current after the outbid email
Severity: medium
Category: prd
Status: open
Requirements: REQ-3, REQ-5, REQ-7
Visible: yes
Product: yes
Files: docs/mockup.html

## What

The email and Leica lot show Maya outbid at $3,025.00. Opening My bids puts her back in the lead at $2,925.00.

[Open the affected preview](../docs/mockup.html#leica-lead-change).

## Expected result

Show Outbid at $3,025.00 in My bids and return to the same lot state. Preserve the earlier leading view for the separate winning scenario.

## Notes

[Review and evidence](../.pod/reports/product-prd-check-20261220T150142Z.md). Checked at 390 and 1280 pixels.

- [Outbid lot](../.pod/screenshots/lotline.html#leica-lead-change)
- [Earlier My bids state](../.pod/screenshots/lotline.html#my-bids)
