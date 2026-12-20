# STR-22: Show sold, unsold and cancelled results
Requirements: REQ-2, REQ-4, REQ-6, REQ-10, REQ-12, REQ-13
Visible: yes
Product: yes
Files: web/app/(public)/lots/, web/components/lots/, web/components/results/, api/app/routers/lot_results.py, api/app/auctions/lot_results.py, api/app/sample_data/results.py, api/tests/test_lot_results.py, web/e2e/results.spec.ts

## What

- Replace bid entry with winner pseudonym and final price, Unsold with no bids, or Cancelled. Keep the affected title and lot photos with zoom.
- Provide a standalone result with actions grouped beside the image on desktop and above the image on phone. Link public history and expose verification as its slice activates it.
- Keep the cancelled direct URL and display the current lot outcome also from closed catalog links.

[Mockup](../docs/mockup.html#leica-closed) · [closed result](../docs/mockup.html#closed-result) · [unsold lot](../docs/mockup.html#unsold-lot) · [cancelled lot](../docs/mockup.html#cancelled-lot)

## Out of scope

Verification computation and payment actions.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Sold result opens from closed catalog | works | The winning pseudonym and price agree with the retained outcome. |
| Try to reuse bid controls on an ended or cancelled lot | fails properly | Result replaces bidding and the server refuses late acceptance. |
| Check direct unsold and cancelled links on desktop and phone | edge | Both show the correct named outcome, history and photo arrangement. |

## Notes

Needs STR-9, STR-16, STR-17 and STR-21.

Include the outcome clarity from [BUG-9](BUG-9.md) and the named ended state from [BUG-10](BUG-10.md).
