# Health and alerting

Poll the web `/healthz`, API `/healthz` and API `/healthz/worker` every ten
seconds. Use separate uptime checks so a web outage and a database outage can be
distinguished. The API checks PostgreSQL readiness, and a worker is ready once a
heartbeat within the last 30 seconds exists. Each worker refreshes its heartbeat
every ten seconds. Route health failures and Sentry error events to the founder's
team, configured to deliver an alert within five minutes. Use
`bin/health-check WEB_ORIGIN API_ORIGIN` as a one-off probe.

Check the database network, authentication and current migration revision if the
API returns `database_unavailable`. A `worker_stale` response calls for checking
that the worker is running the expected SHA and connected to the same database
and queue schema. After restart, verify the heartbeat and queue processing.

In staging send a controlled Sentry error from the API and each independent
monitoring project. Record submission and alert times. Stop the staging worker,
wait for its heartbeat to age out, confirm firing and recovery and save the
elapsed times. Confirm request logs expose only status and generated request ID.
The production web server records framework errors as `web_request_failed`.
Confirm alert events contain an approved event name and SDK metadata. Record
monthly endpoint uptime against the 99.5% target.
