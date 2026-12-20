# BUG-5: Link the expired order to the correct buyer profile
Severity: low
Category: prd
Status: fixed
Requirements: REQ-8, REQ-9
Visible: yes
Product: yes
Files: docs/mockup.html

## What

The unpaid Leica order’s “View Maya Chen’s profile” opens Jordan McKenzie’s public profile.

[Open the affected preview](../docs/mockup.html#order-expired).

## Expected result

Show the unpaid count on the affected buyer’s profile and link to that profile.

## Notes

Founder finding. The order belongs to the sample buyer Maya.

[Review and evidence](../.pod/reports/product-prd-check-20261220T060625Z.md). Check at 390 and 1280 pixels.
