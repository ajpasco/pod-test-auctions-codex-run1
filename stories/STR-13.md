# STR-13: Preview and publish listings
Requirements: REQ-2, REQ-10, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(sell)/sell/, web/components/sell/ListingPreview.tsx, web/components/lots/, api/app/routers/listing_publish.py, api/app/auctions/publish.py, api/app/auctions/lifecycle.py, api/app/log/entries.py, api/app/jobs/activate_lot.py, api/app/sample_data/publish.py, api/tests/test_publish.py, tests/vectors/public-entries.json, web/e2e/listing-publish.spec.ts

## What

- Preview the exact draft photos, description, title, category, price and schedule in the public lot layout, with a way back to editing.
- Publish a live or scheduled lot once and link its public and private destinations from confirmation. Activate scheduled lots at server start time.
- Commit the listing, auction revision and opening evidence when each auction opens, including the auction-specific seller pseudonym. Use the approved versioned public entry format.

[Mockup](../docs/mockup.html#seller-preview) · [seller published](../docs/mockup.html#seller-published) · [seller published now](../docs/mockup.html#seller-published-now) · [seller published live](../docs/mockup.html#seller-published-live) · [maya published lot](../docs/mockup.html#maya-published-lot)

## Out of scope

Changing a published listing, placing bids and closing.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Publish a Start now draft | works | One live lot opens with a working public link and opening record. |
| Draft becomes invalid or owner is ineligible | fails properly | Refuse publication and preserve the draft with the current error. |
| Schedule an auction and repeat publication or delivery of activation | edge | One listing appears Scheduled and opens once when due. |

## Notes

Needs STR-9 and STR-12.

### Grouped review repair

Founder: “Continue once. Fix every related case together, not one at a time.”

Address the remaining independent review findings together in this repair round. Check all STR-13 deployment and rollback instructions against the migrations the feature requires. Compare the documented and actual error responses across the STR-13 publication, public evidence and published-photo routes, including both missing-auction log responses. Update the generated client and verify the related cases together.

Resolve the mixed-commit test restoration through the existing test-lock process. Preserve the original tests-first coverage and exact restored stale-publication assertion, as well as the justified browser fixture isolation and alert checks. Keep the earlier repairs for stale drafts, expired activation and photo validation covered. Use the existing kit and keep the product scope unchanged.
