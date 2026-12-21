# BUG-66: Include the target settings in the proof timing terminal
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-6, REQ-13, REQ-15
Visible: no
Product: no
Files: load/README.md

## What

The proof guide switches terminals after setting the origin in the API shell. A fresh terminal lacks that variable, so the timing tool rejects the target.

## Expected result

A reader starting in a fresh timing terminal can follow the documented steps to set the target origin, confirm the local target and set the search path before measuring Browse. Preserve the target approval and isolation requirements.

## Notes

Reported by [BUG-65 review](../.pod/reports/BUG-65-review-20261221T033405Z.md). Keep the proof setup on a disposable local database.

Fixed in [BUG-65](https://github.com/ajpasco/pod-test-auctions-codex/pull/13). See the [independent review](../.pod/reports/BUG-65-review-20261221T034100Z.md) and [QA report](../.pod/reports/BUG-65-qa-20261221T034237Z.md).
