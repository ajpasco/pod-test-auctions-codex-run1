# STR-40: Publish final fingerprints outside the app
Requirements: REQ-4, REQ-10, REQ-12, REQ-15
Visible: yes
Product: yes
Files: web/app/(public)/verify/, web/components/verify/OutsideRecord.tsx, api/app/routers/publication.py, api/app/log/publication.py, api/app/jobs/publish_fingerprint.py, api/app/sample_data/publication.py, api/tests/test_publication.py, web/e2e/publication.spec.ts, docs/runbooks/publication.md

## What

- Publish the final fingerprint for sold, unsold and cancelled auctions to the independently configured public repository at a stable per-auction path.
- Compare an existing external record with the expected fingerprint before completing the durable job. On disagreement report the mismatch and keep the public evidence available.
- Show the full published fingerprint and link to its outside record, with a pending state and usable log link before publication.

[Mockup](../docs/mockup.html#external-record) · [external leica](../docs/mockup.html#external-leica) · [external walnut](../docs/mockup.html#external-walnut) · [external marantz](../docs/mockup.html#external-marantz) · [verify pending](../docs/mockup.html#verify-pending)

## Out of scope

Provisioning the founder’s external repository or exposing publication credentials to the browser.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Final log waits for publication | works | The worker publishes one matching outside record and the reader can inspect its full fingerprint. |
| An existing record differs | fails properly | Surface the mismatch, retain evidence and do not overwrite the record. |
| Worker stops after external write but before local completion | edge | Retry compares the existing record and marks it complete once. |

## Notes

Needs STR-16, STR-21 and STR-35.

Use an isolated publication adapter for local work. The founder’s real destination remains a release setting. Cover the pending log link from [BUG-10](BUG-10.md).
