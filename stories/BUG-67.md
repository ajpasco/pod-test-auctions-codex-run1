# BUG-67: Keep the Browse timing instructions off the reserved database port
Severity: medium
Category: prd
Workaround: Use the default POD_PORT or a free base whose API port avoids 54329.
Requirements: REQ-6, REQ-13, REQ-15
Visible: no
Product: no
Files: load/README.md

## What

With POD_PORT set to 54324, the documented API and timing commands select port 54329. The API can fail to bind and the timing command could contact the existing Lotline database.

## Expected result

Both terminal examples reject the reserved port before any network operation. Keep the normal isolated local timing setup usable. Verify port selection without binding or connecting to port 54329 or accessing the separate installation.

## Notes

The [second BUG-65 review](../.pod/reports/BUG-65-review-20261221T034100Z.md) identified this in the local timing instructions. [BUG-33](BUG-33.md) covers related collisions in test fixtures.

The [QA dry run](../.pod/reports/BUG-65-qa-20261221T034237Z.md) confirmed the selected port without using the network.
