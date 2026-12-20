# BUG-4: Link public receipts to the correct auction history
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-10
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Both public checks for bid 20 open a log ending at bid 19. The closed example is only accessible from a bidder preview. The empty-code error is missing.

[Open the affected preview](../docs/mockup.html#public-new-live-receipt).

## Expected result

Open each matching log with bid 20 present. Include a signed-out closed receipt match and display the empty-code error beside the input.

## Notes

[Review and evidence](../.pod/reports/product-prd-check-20261220T060625Z.md). Check at 390 and 1280 pixels.
