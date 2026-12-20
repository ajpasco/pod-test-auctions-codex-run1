# BUG-32: Keep the development indicator out of the sample form
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-15
Visible: yes
Product: no
Files: web/next.config.ts, web/proxy.ts, web/e2e/

## What

Start the development web app from a fresh checkout and open the sample form at widths 1280 and 390. The Next.js badge instructions and an unstyled button appear inline with the page when the content security policy blocks the indicator's styling.

## Expected result

Show the sample form with its intended styled controls at both widths without the extra instructions and button. Keep the required content security policy and retry behavior.

## Notes

[STR-0 first QA](../.pod/reports/STR-0-qa-20261220T165334Z.md) recorded dev-indicator-1280.png and dev-indicator-390.png in the story screenshot folder.

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) verified the corrected behavior. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
