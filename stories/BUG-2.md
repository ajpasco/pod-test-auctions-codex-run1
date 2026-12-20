# BUG-2: Keep the current bid and time when raising a maximum
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-3, REQ-5, REQ-7
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Raise maximum takes the extended Leica from $2,925 and 20 bids to the earlier $2,875 and 19 bids. The outbid email opens a lower price than the message shows. Five other lot reviews omit the countdown.

[Open the affected preview](../docs/mockup.html#extended-live).

## Expected result

Carry the current price, count, extended end and bidder maximum through to the new entry. Open the matching email snapshot or a later one. Show the time left for every lot review.

## Notes

[Review and evidence](../.pod/reports/product-prd-check-20261220T060625Z.md). Check at 390 and 1280 pixels.

Keep the current snapshot and maximum on the recovered and changed-minimum review paths. Make the outbid email correspond to a competing bid that takes the lead. [Follow-up review](../.pod/reports/product-prd-check-20261220T144100Z.md).
