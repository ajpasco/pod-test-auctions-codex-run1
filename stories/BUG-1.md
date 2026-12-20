# BUG-1: Keep the listing title clear of the preview toolbar
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-2, REQ-12
Visible: yes
Product: yes
Files: docs/mockup.html

## What

At 390 px the sticky toolbar can cover the title in a scrolled capture of Edit listing, Listing form error or Photo upload error. The initial views opened through the index leave the title visible.

[Open the affected preview](../docs/mockup.html#seller-edit).

## Expected result

Check the title and toolbar while scrolling, focusing the field and following validation links. Keep both the label and the field visible when returning to an error. Compare the three captures with their initial views in .pod/screenshots/form-entry/.

## Notes

[Review and evidence](../.pod/reports/product-prd-check-20261220T060625Z.md). Check at 390 and 1280 pixels.

The main List an item screen also needs the in-flow toolbar at 390 px. [Follow-up review](../.pod/reports/product-prd-check-20261220T144100Z.md).

A phone scroll test also found the overlap in maya-seller-form. Check all five title labels after scrolling 190 pixels from the top of their sections.
