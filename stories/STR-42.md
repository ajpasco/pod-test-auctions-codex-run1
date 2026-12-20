# STR-42: Delete an eligible account and unlink public records
Requirements: REQ-1, REQ-8, REQ-10, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/settings/, web/components/account/DeleteAccount.tsx, api/app/routers/account_deletion.py, api/app/accounts/deletion.py, api/app/notify/privacy.py, api/app/sample_data/account_deletion.py, api/tests/test_account_deletion.py, web/e2e/account-deletion.spec.ts

## What

- Settings lists each unresolved active bid, scheduled/live listing or Awaiting payment order with an owned link. When no blocker remains show deletion confirmation.
- Recheck eligibility in the transaction coordinated with bid admission, listing creation and close. Revoke sessions and remove identifying fields, tokens, settings, contact information and pending delivery payloads.
- Unlink auction pseudonyms from the account and retain anonymous orders and unchanged verifiable public logs. Ensure profiles and retained marketplace records do not expose the deleted identity.

[Mockup](../docs/mockup.html#delete-blocked) · [sofia delete blocked](../docs/mockup.html#sofia-delete-blocked) · [delete confirm](../docs/mockup.html#delete-confirm) · [delete done](../docs/mockup.html#delete-done)

## Out of scope

Account restoration and deletion of the public log.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Delete an account whose bids, listings and orders have resolved | works | Sessions stop working, private data and identity links disappear and public log fingerprints still verify. |
| An unresolved obligation exists | fails properly | Each applicable reason appears with an authorized destination and the account remains active. |
| An eligible confirmation races a new listing, bid or order | edge | Consistent serialization prevents both accepted deletion and an unresolved account obligation. |

## Notes

Needs STR-7, STR-13, STR-18, STR-20, STR-21, STR-29, STR-33 and STR-34.
