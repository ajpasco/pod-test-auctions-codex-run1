# BUG-59: Match the Browse error panel spacing
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-6, REQ-12
Visible: yes
Product: yes
Files: web/components/catalog/, web/app/

## What

When the catalog returns HTTP 503, the retry panel starts 8 pixels too high at 1280 pixels wide and 20 pixels too high at 390 pixels wide relative to the approved layout.

## Expected result

Match the mockup's upper spacing at both widths. Confirm that Retry still restores the selected page after a server error or timeout.

## Notes

[STR-8 second QA](../.pod/reports/STR-8-qa-20261220T192904Z.md) compares the qa-recheck-read-503 and qa-recheck-mockup-read-failure screenshots at 1280 and 390 pixels.

Fixed in [STR-8](https://github.com/ajpasco/pod-test-auctions-codex/pull/9). See the [independent review](../.pod/reports/STR-8-review-20261221T023639Z.md) and [QA report](../.pod/reports/STR-8-qa-20261221T023834Z.md).
