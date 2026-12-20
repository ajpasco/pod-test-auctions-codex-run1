# BUG-12: Show the outcome and receipt after confirming a bid
Severity: medium
Category: prd
Status: open
Requirements: REQ-3, REQ-5
Visible: yes
Product: yes
Files: docs/mockup.html

## What

After recovery, a minimum change or a competing bid, confirmation leaves the mock bidder on the review with a success message. It does not show the result or a receipt.

[Open the affected preview](../docs/mockup.html#bid-current-review).

## Expected result

Show the simulated position, price, extension and copyable matching receipt after confirming from each review. Keep the entry and current auction details intact.

## Notes

Reproduced with $3,100.00 on the recovered and minimum-change paths and $3,200.00 from the outbid email.

[Review and evidence](../.pod/reports/product-prd-check-20261220T150142Z.md). Checked at 390 and 1280 pixels.

- [Review after recovery or a higher minimum](../.pod/screenshots/lotline.html#bid-current-review)
- [Review after a competing bid](../.pod/screenshots/lotline.html#leica-lead-change-review)
