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

### Approved local history rebuild and expiry regression

Founder: “Yes. Keep a local backup first. Rebuild only the unpublished STR-13 history and add the expiry regression together. Preserve all coverage and test-lock rules.”

The local backup is `backup/STR-13-before-rebuild` at `5369906`. Keep that ref intact. Only rebuild unpublished `story/STR-13` commits after the original tests-first commit `1e118d6`. Preserve the original stale-publication snapshot assertion, the justified browser fixture and alert checks, the repaired implementation, and the existing reports. Retain the trusted planning notes in the rebuilt result.

Add a regression that runs activation recovery for an expired scheduled auction and checks both that the auction never goes Live and that activation writes no opening entry. Verify it fails without the expiry guard and passes with the guard. Commit the regression before replaying the implementation, using the required locked-test trailer and rationale. Keep legitimate browser-test changes separate with their required rationale. Compare the rebuilt tracked tree with the backup before handing back, and run the regression, existing checks and test lock. Do not alter any other branch or the kit during the rebuild.

### Approved live and scheduled public listing layout repair

Founder: “Yes. Repair both layouts together within STR-13. Keep working bid history in STR-17. Check both layouts against the approved design on desktop and phone, then run independent review and QA. Continue through the listings batch under the usual gates.”

Repair BUG-220 and BUG-221 together. Compare the freshly published Live page with the approved seller-published-live view at 1280 and 390 CSS pixels. Match the available Time left, Sign in to watch and seller byline presentation and use the existing lot controls and permissions. Working bid history belongs to STR-17. Record that dependency alongside the visual comparison and avoid a dead control or placeholder interaction.

Compare the Scheduled public page with the approved Maya published lot view at both widths. Position the title above the full-width photo, then show status, schedule, price, notice and description in the approved order. Verify both layouts on the actual publication routes, the same scheduled lot after activation, and any shared preview or legacy lot components affected by the repair. Capture both widths with approved local assets. Add regressions before production changes without weakening the original coverage. Keep the backup branch and existing story history intact.
