# BUG-62: Recover countdowns when clock reads are consistently slow
Severity: medium
Category: prd
Workaround: Choose Retry countdowns once latency drops. The countdowns return and the same featured lot stays selected.
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/lib/api.ts, web/components/catalog/CatalogClock.tsx, web/e2e/browse.spec.ts

## What

Two successful clock requests that each take over 500 ms can leave every countdown and urgency badge unavailable even within the ten-second read budget. The absolute deadlines remain visible.

## Expected result

Exercise consistently delayed clock responses. Recover countdowns and urgency once the client can establish reliable server time. Preserve the viewer's local deadline while the estimate is uncertain and ensure a late sample never makes a closed lot appear open.

## Notes

[STR-8 ninth review](../.pod/reports/STR-8-review-20261221T023639Z.md)

[STR-8 third QA](../.pod/reports/STR-8-qa-20261221T023834Z.md) reproduced the issue with two successful 800 ms responses and verified the workaround.
