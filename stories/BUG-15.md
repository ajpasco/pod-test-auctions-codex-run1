# BUG-15: Keep public bid history separate from the bidder view
Severity: medium
Category: prd
Status: open
Requirements: REQ-14
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Back to auction on the signed-out Leica history opens the example bidder’s view showing Maya’s $3,000.00 maximum.

[Open the affected preview](../docs/mockup.html#leica-lead-change-log).

## Expected result

Return visitors to a public view of the same auction. Preserve the signed-in return path when Maya opens her own history.

## Notes

In this local mockup only the screen index and Maya’s own lot link to this history. Its header offers Sign in. All displayed amounts are synthetic.

[Review and evidence](../.pod/reports/product-prd-check-20261220T150142Z.md). Checked at 390 and 1280 pixels.

- [Signed-out history](../.pod/screenshots/lotline.html#leica-lead-change-log)
- [Bidder destination](../.pod/screenshots/lotline.html#leica-lead-change)
