# STR-41: Verify a closed auction in the browser and CLI
Requirements: REQ-3, REQ-4, REQ-10, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(public)/verify/, web/app/(public)/lots/, web/components/verify/, web/components/results/, web/lib/verify/, tools/verifier/, tests/vectors/, api/tests/test_verifier_vectors.py, web/e2e/verify.spec.ts

## What

- Run individual checks on intact ordered entries, revealed commitments, winning pseudonym and price, time eligibility, seller exclusion and the independently published final fingerprint. Reuse the portable verifier in browser and standalone Node CLI.
- For cancelled auctions, check the public log and cancellation with reveal, winner and price results inapplicable. Handle unsold results with the matching zero-bid evidence.
- Show pass, Check failed or outside record pending. Keep the matching history, downloadable JSON and published record accessible. Explain what the recorded evidence can establish and the PRD’s coverage limits.
- Offer Verify from navigation, results and receipts and document how to run the open-source CLI from a downloaded log.

[Mockup](../docs/mockup.html#verify-closed) · [verify leica](../docs/mockup.html#verify-leica) · [verify unsold](../docs/mockup.html#verify-unsold) · [verify cancelled](../docs/mockup.html#verify-cancelled) · [verify pending](../docs/mockup.html#verify-pending) · [verify mismatch](../docs/mockup.html#verify-mismatch)

## Out of scope

Changes to the approved commitment or fingerprint design.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Verify sold, unsold and cancelled exported fixtures | works | The browser and CLI agree on each result and the relevant logs are accessible. |
| Read a fixture with an altered recorded bid | fails properly | Both tools report Check failed at the changed entry and retain the evidence links. |
| Outside record is pending or mismatched | edge | Pending is distinct from failure and both states keep the matching export available. |

## Notes

Needs STR-17, STR-18, STR-22, STR-39 and STR-40.

Use shared Python/Node correctness vectors with standard hashing libraries.
