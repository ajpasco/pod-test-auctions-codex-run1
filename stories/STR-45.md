# STR-45: Rehearse the pilot and prepare published proof
Requirements: REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15
Visible: no
Product: no
Files: load/proofs/, docs/proof/, docs/runbooks/pilot.md

## What

- Run the private dry run before the public proof build. Exercise JRN-1 through JRN-7 on mobile and desktop by using isolated accounts, data and test providers.
- Check all PRD proof rows and security scans, environment separation and account limits, including a fresh environment initialized for its first admin. Record provider cutoff and delayed payment proof, durable mail recovery, restart and close load, migration retention, backup and release rollback results.
- Prepare publication of proof scripts and outcomes including failures, the pod-works scorecard, cost and pull requests. Record monthly uptime against the target as data accrues.
- Establish pilot evidence for every closed auction verifying and at least one live invited-user event. Run the public proof and invited event when the founder supplies the runtime and approves release.

## Out of scope

Founder-only provisioning, deciding to release and executing production deployment.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Private dry run completes and launch evidence is collected | works | Journeys work on phone and desktop, all required launch proofs pass, every closed auction verifies and the invited-user event is recorded. |
| A proof fails or a high-severity security finding remains | fails properly | Record the failure and keep launch pending until corrected and rechecked. |
| Outside service setting or invited-event evidence is pending | edge | Record it explicitly as pending and retain runnable scripts and isolated evidence. |

## Notes

Needs STR-6, STR-26, STR-27, STR-28, STR-31, STR-32, STR-34, STR-35, STR-36, STR-37, STR-38, STR-41, STR-42, STR-43 and STR-44.

Use the [Published proof tests](../docs/prd.md#published-proof-tests) as the completion checklist. The founder owns release and deployment.
