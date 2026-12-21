# BUG-52: Keep older workers from claiming new email scans
Severity: medium
Category: core-flow
Workaround: Drain the previous workers and confirm the new worker processes a scan.
Status: fixed
Requirements: REQ-7, REQ-15
Visible: no
Product: no
Files: api/app/jobs/delivery.py, api/tests/test_delivery.py, README.md

## What

During a rolling deployment, older workers can take a scan from the new queue. They do not recognize the task, so the scan fails and pending mail waits.

## Expected result

Exercise a rollout with both worker versions present. Ensure new email scans run on compatible workers and pending deliveries progress without duplicate sends. Document the rollout sequence and how to verify the first scan.

## Notes

[STR-3 fourth review](../.pod/reports/STR-3-review-20261220T190235Z.md)

Fixed in [STR-3](https://github.com/ajpasco/pod-test-auctions-codex/pull/8). See the [independent review](../.pod/reports/STR-3-review-20261220T221052Z.md) and [QA report](../.pod/reports/STR-3-qa-20261220T221245Z.md).
