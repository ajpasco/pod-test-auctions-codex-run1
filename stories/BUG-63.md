# BUG-63: Require HTTPS for off-host sign-in traffic
Severity: critical
Category: security
Requirements: REQ-1, REQ-14, REQ-15
Visible: no
Product: no
Files: web/lib/env.ts, web/app/api/, web/tests/, README.md

## What

A hosted web configuration accepts an off-host API origin over plain HTTP. The web app can then forward a sign-in password or a session cookie over an unencrypted connection.

## Expected result

Reject an insecure off-host API origin before any credentials can be forwarded. Accept a valid hosted HTTPS destination. Preserve supported local development and test setups without allowing a remote host to qualify as local.

## Notes

The [foundation review](../.pod/reports/foundation-batch-review-20261221T025138Z.md) found this in the interaction between STR-0 and STR-2. Verify the configuration boundary locally with synthetic values, with no traffic to a real provider or production host. Keep tests and existing sign-in protections intact.
