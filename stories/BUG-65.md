# BUG-65: Exercise the live Browse query with the 100,000-row proof seed
Severity: high
Category: prd
Status: fixed
Requirements: REQ-6, REQ-13, REQ-15
Visible: no
Product: no
Files: api/app/dev.py, api/app/sample_data/, api/tests/, load/, README.md, docs/runbooks/

## What

The proof seed populates proof_listings. Browse reads listings joined to auctions. The claimed 100,000-row workload does not reach the real catalog query.

## Expected result

The documented proof setup should populate the actual Browse workload with the required volume of eligible data. Verify the rows reach the same query used for the public catalog, including ordered pagination. Preserve the normal example data, repeatable setup and isolation of proof runs.

## Notes

The [foundation review](../.pod/reports/foundation-batch-review-20261221T025138Z.md) identified this across STR-0, STR-1 and STR-8. Use the existing local disposable proof setup. Do not run a hosted load test or access another installation.

Fixed in [BUG-65](https://github.com/ajpasco/pod-test-auctions-codex/pull/13). See the [independent review](../.pod/reports/BUG-65-review-20261221T034100Z.md) and [QA report](../.pod/reports/BUG-65-qa-20261221T034237Z.md).
