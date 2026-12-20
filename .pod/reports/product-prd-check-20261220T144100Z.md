role: prd-check
story: product
provider: codex
model: gpt-6.2-sol
effort: high
sandbox: read
started: 2026-12-20T14:41:00Z
finished: 2026-12-20T14:44:43Z
exit: 0
tokens: input=1847908 cached=1697795 cache_write=0 output=9634
turns: 1
cost_usd: 0.57
verdict: changes
commits:
tests:
screenshots:
---

Reviewed all 187 mockup sections at 390 and 1280 px, including all 12 emails. The fresh captures show original local illustrations, including the Eames ottoman and the full lamp and Hasselblad in the published views. The extended raise and five additional bid reviews retain the selected lot and countdown. Maya’s scheduled lamp, the seller-cancelled Hasselblad, both public live receipt histories, signed-out closed receipt lookup, the empty-code error and Maya’s unpaid-order profile are present and linked correctly.

### REQ-2 and REQ-12 · Listing toolbar covers the Title label · fix

Severity: medium  
Category: visual

At 390 px, the sticky Preview listing toolbar covers the Title label in the main List an item capture. The edit, validation and upload-error captures now show their labels. Apply the same in-flow toolbar treatment to the main form and recapture it. [Main form](/Users/jay/orca/workspaces/pod-test/auctions-codex/.pod/screenshots/prd/seller-form-390.png) · [Toolbar CSS](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:350)

### REQ-3 and REQ-5 · Bid review reverts to stale values · fix

Severity: medium  
Category: prd

After reconnection or a changed minimum, the form shows $2,900.00 and two minutes left. Review bid opens the earlier $2,875.00 and 1m 42s snapshot. Carry the current price, deadline and entered maximum through review and confirmation. [Recovered bid](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:821) · [Changed minimum and review](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:886)

### REQ-7 · The outbid email shows the wrong triggering event · fix

Severity: medium  
Category: prd

The email and lot now agree on $2,900.00. The linked history shows Maya’s own bid tying an existing leader, so the lead never changed away from her. Show a competing bid that takes the lead from Maya and link the email to that auction state. [Outbid email](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:1386) · [Linked history](/Users/jay/orca/workspaces/pod-test/auctions-codex/.pod/screenshots/prd/leica-outbid-live-log-390.png)

### REQ-2 · Start-now publication leads back to a scheduled listing · fix

Severity: medium  
Category: prd

Sofia’s confirmation says the Hasselblad is Live, but My listings still shows it as Scheduled. View listing opens a seller-only preview. Carry the Live status into My listings and link the confirmation to the public Live view. [Publication](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:1473) · [My listings](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:1213)

### REQ-6 and REQ-12 · Search labels and inline tap targets · backlog

Severity: low  
Category: visual

Catalog search has an accessible name but uses placeholder text as its only visible label. The inline seller link still falls short of 44 px, as tracked in BUG-6. Add a persistent label to the search field and enlarge the inline target while keeping 8 px between adjacent controls. [Catalog search](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup.html:579) · [Seller link](/Users/jay/orca/workspaces/pod-test/auctions-codex/.pod/screenshots/prd/bid-390.png)

### Checks for the orchestrator

Section IDs are unique, every section is indexed and local image references resolve. Informative images have alt text. Primary button text measures 4.82:1 from the CSS, and the checked secondary and status text pairs meet 4.5:1. The supplied render notes record local Geist loading and zero external requests. This review used the supplied captures and source. Dark rendering, contrast over illustrations, hover and focus rendering, keyboard traversal and focus return, reduced motion, intermediate widths, spacing across every control, watch persistence and the linked publication page still need direct browser verification. [Render notes](/Users/jay/orca/workspaces/pod-test/auctions-codex/docs/mockup-findings.md)
