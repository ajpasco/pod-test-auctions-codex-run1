role: prd-check
story: product
provider: codex
model: gpt-6.2-sol
effort: high
sandbox: read
started: 2026-12-20T04:59:46Z
finished: 2026-12-20T05:03:51Z
exit: 0
tokens: input=2525948 cached=2405813 cache_write=0 output=10444
turns: 1
cost_usd: 0.59
verdict: changes
commits:
tests:
screenshots:
---

Reviewed the PRD, all four founder files, the prior PRD report, and all 117 mockup sections at 390 and 1280 px. All seven journeys reference requirements with acceptance criteria. The four must-haves are addressed, and the opening index links every section, including all 12 emails. The findings below are marked fix.

### REQ-3, REQ-10 and REQ-14 · Private information in the mockup
Severity: critical
Category: security

`bid-outbid` confirms that the live leader has the same maximum while displaying the viewer’s exact maximum. Seller navigation also links Sofia’s Settings to Maya’s private account screen. Remove the tie disclosure and show settings for the signed-in account in each role preview.

### REQ-3, REQ-5 and REQ-7 · Bid outcomes and recovery
Severity: high
Category: core-flow

`bid-accepted` and `bid-outbid` share one receipt for different outcomes. The outbid state lacks Copy receipt and omits the count and extension. `email-outbid` opens the confirmation for a newly submitted bid, and `reconnecting` leads to a leading state without showing the retained draft after refresh. Use consistent records per scenario, draw recovery before confirmation, and link the notification to the affected live lot.

### REQ-6 and REQ-7 · Catalog navigation and state
Severity: medium
Category: core-flow

`browse` puts the Porsche first despite its longer countdown, and `catalog-page-2` repeats page-one lots. Hasselblad links in `search-results` and `watchlist` open the Leica. Signed-in search and carousel links switch to visitor navigation, and toggling a heart updates the controls while the Watchlist stays fixed. Align sorting, page contents, lot links, and saved states with the active account.

### REQ-1, REQ-2, REQ-8, REQ-12 and REQ-14 · Missing journey states
Severity: medium
Category: prd

Draw the unconfirmed bid/sell guard, a reset form error, invalid search bounds, a listing photo error with prior selections retained, immediate publication, seller Awaiting payment, and eligible deletion from Settings. `seller-preview` also omits the buyer-facing description, and `email-sold` opens the Paid example. Use the entered listing in the preview and show the seller’s order before payment.

### REQ-10 and REQ-11 · Public evidence
Severity: medium
Category: prd

`verify-cancelled` claims to check the Marantz cancellation but offers no public log, cancellation entry, or export. `verify-unsold` and `verify-leica` also lack export and outside-record links. The closed Leica receipt action returns to a live match. Draw the matching evidence for each terminal state and specify whether maximums are revealed on cancellation.

### REQ-7, REQ-8, REQ-14 and REQ-15 · Criteria needing resolution
Severity: medium
Category: prd

REQ-7 adds an unpaid-email opt-out without a clear founder source, while REQ-8 promises the seller an email at expiry. Reconcile both and update Settings. Define which order statuses block deletion and when the block lifts. Preserve the founder’s one-second restart criterion explicitly in the proof and state how published tests cover the remaining claims.

### REQ-6 · Catalog and lot presentation
Severity: medium
Category: visual

At both widths, the catalog repeats generic item art and bare lot pages replace the specified overlay. The desktop banner splits the copy from the image, and the featured title stays at 32 px where the founder specified roughly 58 px at 1440. At 390, the search icon is absent and the short countdown has only a red edge. Use distinct offline imagery, match the supplied layout, show dialog close and scroll behavior, and apply the urgent treatment to the timer itself.

### REQ-6 and REQ-12 · Touch, focus and field cues
Severity: medium
Category: visual

At 390, `bid` and `bid-invalid` put Review bid partly or fully below the initial viewport. Receipt codes wrap in `bid-accepted` and `bid-outbid`. The wordmark and seller links are under 44 px, adjacent action groups touch, and resting white field borders have about 1.54:1 contrast. Fit the bidding action and field help, keep receipt codes on a full row, and use 44 px targets with 8 px gaps and clearer field boundaries. Keep the seller form actions reachable while scrolling.

### Checks for the orchestrator

Source inspection confirmed explicit names for the illustrated lots and icon controls, visible form labels, focus styles, local assets, and system-theme CSS. The supplied captures show the light appearance. Dark rendering, keyboard traversal and focus visibility, live hover states, and the rendered font could not be independently verified from them. Escape dismissal is missing in source. The founder’s reference PNGs are absent from the worktree, so visual comparisons used the written mockup spec.
