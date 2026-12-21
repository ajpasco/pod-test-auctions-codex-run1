# BUG-91: Match the invitation email heading on phones
Severity: medium
Category: visual
Status: fixed
Requirements: REQ-1, REQ-7, REQ-11, REQ-12, REQ-15
Visible: yes
Product: yes
Files: api/app/notify/templates/invite.py

## What

The delivered heading fits on one line at 390 pixels while the approved invitation wraps it.

## Expected result

Match the intended heading width, font size and line breaks at phone width. Keep the delivered action usable and preserve the plain-text option.

## Notes

See [STR-4 qa](../.pod/reports/STR-4-qa-20261221T150430Z.md).

Fixed in [STR-4](https://github.com/ajpasco/pod-test-auctions-codex/pull/23). See the [review](../.pod/reports/STR-4-review-20261221T151415Z.md) and [QA report](../.pod/reports/STR-4-qa-20261221T151929Z.md).
