# STR-43: Prove backups and isolated restore
Requirements: REQ-8, REQ-10, REQ-14, REQ-15
Visible: no
Product: no
Files: bin/backup, bin/restore, api/app/jobs/backups.py, api/app/settings.py, api/tests/test_backup_restore.py, load/proofs/restore/, docs/runbooks/backup-restore.md, README.md

## What

- Schedule a consistent daily PostgreSQL dump to private storage and retain the corresponding photo objects plus restore manifest, checksum and key/version references.
- Restore into a fresh isolated database with outgoing delivery disabled. Verify every restored auction log and reconcile accepted bids, orders, photos and outstanding jobs.
- Document before-launch and monthly restore drills, dated evidence and fail-closed release backup behavior.

## Out of scope

Deploying the app or running a restore against production.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Restore the most recent isolated nightly backup | works | All expected logs verify and restored records, photos, jobs and orders reconcile. |
| Expected checksum, private object or restore key is missing | fails properly | The backup or restore fails closed with a scrubbed error and no success record. |
| Back up across a sale with work outstanding | edge | Recovered state keeps one order and enough durable information to complete outstanding jobs when enabled. |

## Notes

Needs STR-0, STR-21, STR-30, STR-40, STR-41 and STR-42.
