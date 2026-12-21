# BUG-64: Protect baseline data and pending jobs on downgrade to base
Severity: critical
Category: data
Status: fixed
Requirements: REQ-7, REQ-15
Visible: no
Product: no
Files: api/alembic/versions/, api/tests/, docs/runbooks/

## What

The marketplace can be empty while baseline records or pending jobs still exist. A downgrade to base can pass the marketplace guard and drop those records.

## Expected result

Refuse the destructive downgrade transactionally when protected data or work would be lost. Verify the records, jobs and schema version survive a rejected downgrade. Preserve the existing safe rollback behavior for an empty disposable installation and all marketplace retention checks.

## Notes

The [foundation review](../.pod/reports/foundation-batch-review-20261221T025138Z.md) found this across STR-0, STR-1 and STR-3. Reproduce solely in the isolated test database with synthetic rows. Never run a downgrade against an existing user database or the separate Lotline installation.

Fixed in [BUG-64](https://github.com/ajpasco/pod-test-auctions-codex/pull/12). See the [independent review](../.pod/reports/BUG-64-review-20261221T031904Z.md) and [QA report](../.pod/reports/BUG-64-qa-20261221T032026Z.md).
