# Initialize the first Lotline administrator

Run this from the deployed revision for a fresh staging or production database.
Apply the migrations and start the web, API and email worker first. Use the
deployed API environment, including `APP_ENV`, `APP_HOST`, `DATABASE_URL`,
`SEAL_KEY` and `ADMIN_EMAIL`. The worker needs the same sealing key and access
to the same database. Set `ADMIN_EMAIL` to a mailbox you control.

From the repository root, run:

```sh
uv run --directory api --locked python -m app.accounts.bootstrap_admin
```

1. `invited` means the worker has an invitation queued for `ADMIN_EMAIL`.
   Open **Accept invite**, enter that address, and create the account. The
   invitation expires in seven days. Rerunning the command while an invitation
   is active reports `awaiting_registration`. After an unused invite expires,
   rerunning the command queues a replacement.
2. Open the confirmation email and choose **Confirm email** on the page.
   The link expires in seven days. A run before confirmation reports
   `awaiting_confirmation` while a link is active. If the link expires, rerun
   the command. `confirmation_reissued` means a fresh link was queued for the
   same account. Open the newest confirmation email.
3. Run the command again. `granted` means the confirmed account became the
   first administrator. Open `/admin/invite` in the same browser to send the
   first marketplace invitation. Later runs report `already_initialized`.
   The grant is recorded once in the admin audit log.

If email is delayed, check the worker and notification status using the
[health runbook](health.md). If the mailbox changes during setup, stop and
investigate the database and delivery state before proceeding. Keep invitation
and confirmation links private.
