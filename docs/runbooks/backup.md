# Backup and restore

Schedule `bin/backup` daily on the founder-managed operator runner. Supply
`APP_ENV=production`, `RESOURCE_NAMESPACE`, the production `DATABASE_URL`
with a dedicated read credential, and `BACKUP_DB_ROOT_CERT` for PostgreSQL
TLS verification. Use a compatible `pg_dump` on the runner and provision the
pinned Python version as described in the [README](../../README.md). The hook
resolves pinned uv from the runner PATH or the checkout's `.pod/tools`. Set
`R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_BACKUP_BUCKET`,
`BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY` and
`BACKUP_R2_PRIVACY_TOKEN`. Limit the S3 credentials to the private backup
bucket. The privacy token needs permission to read its R2 managed and custom
domain settings. Keep independent Worker routes and proxies away from the
backup bucket.

The hook checks that managed and custom public access are disabled. It takes a
consistent PostgreSQL custom-format dump, uploads it with SHA-256 metadata,
reads back the stored metadata and bytes, compares the checksum and rechecks
bucket privacy. The release hook requires success before a release with changed
migrations can merge. Save the object key and checksum in the operator backup
catalog. Keep the associated photo object versions and recovery keys in the
private recovery manifest as photo storage becomes available.

Before launch and monthly, download through private access and compare both the
published recovery checksum and the object's checksum metadata. Restore into a
fresh, isolated database using `pg_restore --exit-on-error --no-owner
--dbname=RESTORE_DATABASE` with scratch-host credentials and external sends
disabled. Keep the restore database and backup separate from the running
environment. Check the Alembic revision, representative IDs and relationships,
UTC timestamps, amounts, fingerprints, and as features land, bids, receipts,
logs, orders, photo manifests and pending jobs. Record duration and results
without including personal data or credentials.
