role: design-check
story: product
provider: codex
model: gpt-6.2-sol
effort: high
sandbox: read
started: 2026-12-20T05:27:08Z
finished: 2026-12-20T05:31:58Z
exit: 0
tokens: input=2575578 cached=2389116 cache_write=0 output=11281
turns: 1
cost_usd: 0.72
verdict: changes
commits:
tests:
screenshots:
---

Reviewed all 246 supplied captures for 123 sections at 390 and 1280 px. I used the prior review’s 390 × 844 viewport for first-screen judgments and compared the catalog and lot views with the supplied Lotline reference and the mockup’s stated goals for photography, countdowns, and bidding controls.

The revised captures show distinct lots on page two, desktop overlays for lot details and bid entry, visible phone bid actions, filled hearts on saved lots, and evidence links on the Leica, unsold, and cancelled results. The seller preview now shows the photo and description. Both moderation screens retain the context needed to confirm. All 12 email previews show a clear next action at both widths.

The live outbid notice still discloses the competing maximum, as recorded in the PRD check. The captures show visible controls and messages. Link destinations and account isolation require interaction evidence. [Phone outbid capture](/Users/jay/orca/workspaces/pod-test/auctions-codex/.pod/screenshots/prd/bid-outbid-390.png) · [Desktop outbid capture](/Users/jay/orca/workspaces/pod-test/auctions-codex/.pod/screenshots/prd/bid-outbid-1280.png)

Category: visual

- browse | 390 | .pod/screenshots/prd/browse-390.png | check 6 | Severity: medium | sure | The status strip ends at Scheduled. Closed is outside the visible strip, with no cue that more choices are available.
- browse | 390 | .pod/screenshots/prd/browse-390.png | check 10 | Severity: low | sure | Only some lot titles start with disclosure triangles, so the way to open a lot appears to vary from card to card.
- browse | 1280 | .pod/screenshots/prd/browse-1280.png | check 10 | Severity: low | sure | Only some lot titles start with disclosure triangles, so the way to open a lot appears to vary from card to card.
- featured-eames-detail | 390 | .pod/screenshots/prd/featured-eames-detail-390.png | check 8 | Severity: low | sure | The title and description include a matching ottoman. The photo shows only the chair.
- featured-eames-detail | 1280 | .pod/screenshots/prd/featured-eames-detail-1280.png | check 8 | Severity: low | sure | The photo shows only the chair from the advertised set and cuts through its headrest and base.
- nikon-detail | 390 | .pod/screenshots/prd/nikon-detail-390.png | check 10 | Severity: medium | sure | A flat model drawing is the only image on the lot detail, leaving the bidder without a condition photo to inspect.
- nikon-detail | 1280 | .pod/screenshots/prd/nikon-detail-1280.png | check 10 | Severity: medium | sure | A flat model drawing is the only image on the lot detail, leaving the bidder without a condition photo to inspect.
- hasselblad-detail | 1280 | .pod/screenshots/prd/hasselblad-detail-1280.png | check 8 | Severity: low | sure | The main photo cuts through the waist-level finder and the bottom of the lens.
- search-results | 390 | .pod/screenshots/prd/search-results-390.png | check 2 | Severity: low | sure | The lone result occupies half the screen width, while the expanded form and orange Apply filters button draw attention first.
- search-results | 390 | .pod/screenshots/prd/search-results-390.png | check 3 | Severity: low | sure | Clear filters touches the result card and reads as an action belonging to that lot.
- search-results | 1280 | .pod/screenshots/prd/search-results-1280.png | check 3 | Severity: low | sure | Clear filters touches the result card and reads as an action belonging to that lot.
- scheduled | 390 | .pod/screenshots/prd/scheduled-390.png | check 8 | Severity: low | sure | The scheduled Hasselblad uses the same photo as the live Hasselblad, making two listings with different prices and start states look like the same item.
- scheduled | 1280 | .pod/screenshots/prd/scheduled-1280.png | check 8 | Severity: low | sure | The scheduled Hasselblad uses the same photo as the live Hasselblad, making two listings with different prices and start states look like the same item.
- scheduled-lot | 390 | .pod/screenshots/prd/scheduled-lot-390.png | check 2 | Severity: low | sure | The generic heading and large image dominate the page. The lot name and opening time read as secondary details underneath.
- scheduled-lot | 1280 | .pod/screenshots/prd/scheduled-lot-1280.png | check 2 | Severity: low | sure | The generic heading and large image dominate the page. The lot name and opening time read as secondary details near the bottom.
- closed-catalog | 390 | .pod/screenshots/prd/closed-catalog-390.png | check 2 | Severity: low | sure | Sold and Unsold cards give identical treatment to their dollar figures, leaving the unsold lot’s $800 unexplained.
- closed-catalog | 390 | .pod/screenshots/prd/closed-catalog-390.png | check 10 | Severity: low | sure | The Technics and Walnut Lounge Chair appear as abstract blocks beside the photographic live catalog.
- closed-catalog | 1280 | .pod/screenshots/prd/closed-catalog-1280.png | check 2 | Severity: low | sure | Sold and Unsold cards give identical treatment to their dollar figures, leaving the unsold lot’s $800 unexplained.
- closed-catalog | 1280 | .pod/screenshots/prd/closed-catalog-1280.png | check 10 | Severity: low | sure | The Technics and Walnut Lounge Chair appear as abstract blocks beside the photographic live catalog.
- unsold-lot | 390 | .pod/screenshots/prd/unsold-lot-390.png | check 8 | Severity: low | sure | The large chair illustration is clipped at the top and looks like two overlapping blocks, drawing attention away from the no-bid result.
- unsold-lot | 1280 | .pod/screenshots/prd/unsold-lot-1280.png | check 8 | Severity: low | sure | The large chair illustration is clipped at the top and looks like two overlapping blocks, drawing attention away from the no-bid result.
- sign-in | 390 | .pod/screenshots/prd/sign-in-390.png | check 3 | Severity: low | sure | The Sign in and Forgot password? buttons touch.
- sign-in | 1280 | .pod/screenshots/prd/sign-in-1280.png | check 3 | Severity: low | sure | The Sign in and Forgot password? buttons touch.
- sign-in-invalid | 390 | .pod/screenshots/prd/sign-in-invalid-390.png | check 7 | Severity: low | sure | The incorrect-credentials state removes the password reset action shown on the initial form.
- sign-in-invalid | 1280 | .pod/screenshots/prd/sign-in-invalid-1280.png | check 7 | Severity: low | sure | The incorrect-credentials state removes the password reset action shown on the initial form.
- bidder-browse | 390 | .pod/screenshots/prd/bidder-browse-390.png | check 6 | Severity: medium | sure | The status strip ends at Scheduled. Closed is outside the visible strip, with no cue that more choices are available.
- bidder-browse | 390 | .pod/screenshots/prd/bidder-browse-390.png | check 8 | Severity: medium | sure | The signed-in grid ends after eight lots with no visible way to continue to page two.
- bidder-browse | 390 | .pod/screenshots/prd/bidder-browse-390.png | check 10 | Severity: low | sure | Only some lot titles start with disclosure triangles, so the way to open a lot appears to vary from card to card.
- bidder-browse | 1280 | .pod/screenshots/prd/bidder-browse-1280.png | check 8 | Severity: medium | sure | The signed-in grid ends after eight lots with no visible way to continue to page two.
- bidder-browse | 1280 | .pod/screenshots/prd/bidder-browse-1280.png | check 10 | Severity: low | sure | Only some lot titles start with disclosure triangles, so the way to open a lot appears to vary from card to card.
- bid | 390 | .pod/screenshots/prd/bid-390.png | check 2 | Severity: low | sure | The Leica shows an outline heart in the bid view, despite being marked watched in the signed-in catalog.
- bid | 1280 | .pod/screenshots/prd/bid-1280.png | check 2 | Severity: low | sure | The Leica shows an outline heart in the bid view, despite being marked watched in the signed-in catalog.
- bid-review | 390 | .pod/screenshots/prd/bid-review-390.png | check 2 | Severity: low | sure | The private maximum being authorized carries the same visual weight as the public price and other summary values.
- bid-review | 1280 | .pod/screenshots/prd/bid-review-1280.png | check 2 | Severity: low | sure | The private maximum being authorized carries the same visual weight as the public price and other summary values.
- bid-failed | 390 | .pod/screenshots/prd/bid-failed-390.png | check 7 | Severity: low | sure | The retry form keeps the amount and drops the lot name and remaining time.
- bid-failed | 1280 | .pod/screenshots/prd/bid-failed-1280.png | check 7 | Severity: low | sure | The retry form keeps the amount and drops the lot name and remaining time.
- bid-accepted | 390 | .pod/screenshots/prd/bid-accepted-390.png | check 8 | Severity: low | sure | The receipt wraps after the hyphen, making a single code look like two values.
- bid-outbid | 390 | .pod/screenshots/prd/bid-outbid-390.png | check 7 | Severity: medium | sure | The accepted bid repeats the winning example’s receipt despite the different bid amount. The screen also lacks a Copy receipt action.
- bid-outbid | 390 | .pod/screenshots/prd/bid-outbid-390.png | check 2 | Severity: low | sure | Raise bid is the primary action. The bid count, time remaining and extension status have disappeared.
- bid-outbid | 390 | .pod/screenshots/prd/bid-outbid-390.png | check 8 | Severity: low | sure | The receipt wraps after the hyphen, making a single code look like two values.
- bid-outbid | 1280 | .pod/screenshots/prd/bid-outbid-1280.png | check 7 | Severity: medium | sure | The accepted bid repeats the winning example’s receipt despite the different bid amount. The screen also lacks a Copy receipt action.
- bid-outbid | 1280 | .pod/screenshots/prd/bid-outbid-1280.png | check 2 | Severity: low | sure | Raise bid is the primary action. The bid count, time remaining and extension status have disappeared.
- extended-live | 390 | .pod/screenshots/prd/extended-live-390.png | check 2 | Severity: low | sure | The revised countdown blends into the extension sentence and date, while the price carries the strongest visual weight.
- extended-live | 390 | .pod/screenshots/prd/extended-live-390.png | check 10 | Severity: medium | sure | The Leica’s photo becomes a generic camera silhouette when the auction is extended. The zoom control hangs against the bottom of the placeholder.
- extended-live | 1280 | .pod/screenshots/prd/extended-live-1280.png | check 2 | Severity: low | sure | The revised countdown blends into the extension sentence and date, while the price carries the strongest visual weight.
- extended-live | 1280 | .pod/screenshots/prd/extended-live-1280.png | check 5 | Severity: low | sure | The extended state drops the catalog backdrop and close control used by the live bidding view, making the state change look like a separate page.
- extended-live | 1280 | .pod/screenshots/prd/extended-live-1280.png | check 10 | Severity: medium | sure | The Leica’s photo becomes a generic camera silhouette when the auction is extended. The zoom control hangs against the bottom of the placeholder.
- leica-closed | 390 | .pod/screenshots/prd/leica-closed-390.png | check 10 | Severity: medium | sure | The Leica’s photo becomes a generic camera silhouette at closing. The zoom control hangs against the bottom of the placeholder.
- leica-closed | 1280 | .pod/screenshots/prd/leica-closed-1280.png | check 5 | Severity: low | sure | The closed state drops the catalog backdrop and close control used by the live bidding view, making the state change look like a separate page.
- leica-closed | 1280 | .pod/screenshots/prd/leica-closed-1280.png | check 10 | Severity: medium | sure | The Leica’s photo becomes a generic camera silhouette at closing. The zoom control hangs against the bottom of the placeholder.
- my-bids | 390 | .pod/screenshots/prd/my-bids-390.png | check 2 | Severity: low | sure | Leading and Outbid blend into secondary text beside unlabeled amounts, making the active positions hard to scan.
- my-bids | 390 | .pod/screenshots/prd/my-bids-390.png | check 8 | Severity: low | sure | The Walnut Lounge Chair appears as a lost bid here and as a lot with zero bids in its public result.
- my-bids | 1280 | .pod/screenshots/prd/my-bids-1280.png | check 2 | Severity: low | sure | Leading and Outbid blend into secondary text beside unlabeled amounts, making the active positions hard to scan.
- my-bids | 1280 | .pod/screenshots/prd/my-bids-1280.png | check 8 | Severity: low | sure | The Walnut Lounge Chair appears as a lost bid here and as a lot with zero bids in its public result.
- settings | 390 | .pod/screenshots/prd/settings-390.png | check 2 | Severity: low | sure | The large solid checkmarks draw more attention than the preference names and Save preferences.
- settings | 390 | .pod/screenshots/prd/settings-390.png | check 3 | Severity: low | sure | Save preferences touches the separate Sign out and Delete account row.
- settings | 1280 | .pod/screenshots/prd/settings-1280.png | check 2 | Severity: low | sure | The large solid checkmarks draw more attention than the preference names and Save preferences.
- settings | 1280 | .pod/screenshots/prd/settings-1280.png | check 3 | Severity: low | sure | Save preferences touches the separate Sign out and Delete account row.
- suspended | 1280 | .pod/screenshots/prd/suspended-1280.png | check 7 | Severity: low | sure | The page says selling is unavailable while the header still presents Sell as an active destination.
- verify | 390 | .pod/screenshots/prd/verify-390.png | check 3 | Severity: low | sure | Check receipt touches the shortcut for the closed Technics auction.
- verify | 1280 | .pod/screenshots/prd/verify-1280.png | check 3 | Severity: low | sure | Check receipt touches the shortcut for the closed Technics auction.
- receipt-unknown | 390 | .pod/screenshots/prd/receipt-unknown-390.png | check 3 | Severity: low | sure | Check receipt and View public log touch.
- receipt-unknown | 1280 | .pod/screenshots/prd/receipt-unknown-1280.png | check 3 | Severity: low | sure | Check receipt and View public log touch.
- receipt-search | 390 | .pod/screenshots/prd/receipt-search-390.png | check 3 | Severity: low | sure | Check receipt touches Use saved Leica receipt.
- receipt-search | 1280 | .pod/screenshots/prd/receipt-search-1280.png | check 3 | Severity: low | sure | Check receipt touches Use saved Leica receipt.
- new-live-receipt | 390 | .pod/screenshots/prd/new-live-receipt-390.png | check 7 | Severity: low | sure | The latest receipt result omits the recorded time shown on the other live receipt result.
- new-live-receipt | 1280 | .pod/screenshots/prd/new-live-receipt-1280.png | check 7 | Severity: low | sure | The latest receipt result omits the recorded time shown on the other live receipt result.
- live-log | 390 | .pod/screenshots/prd/live-log-390.png | check 8 | Severity: low | sure | The visible bid history stops at bid 16 with no indication that the view is an excerpt.
- live-log | 1280 | .pod/screenshots/prd/live-log-1280.png | check 8 | Severity: low | sure | The visible bid history stops at bid 16 with no indication that the view is an excerpt.
- closed-result | 390 | .pod/screenshots/prd/closed-result-390.png | check 2 | Severity: low | sure | A generic turntable illustration occupies most of the screen while the winner and final price sit in secondary rows below it.
- closed-result | 1280 | .pod/screenshots/prd/closed-result-1280.png | check 2 | Severity: low | sure | A generic turntable illustration occupies most of the screen, pushing the winner, price and verification actions to the bottom.
- closed-log | 390 | .pod/screenshots/prd/closed-log-390.png | check 8 | Severity: low | sure | The visible log shows bids 9 through 7 without indicating that the list is an excerpt.
- closed-log | 1280 | .pod/screenshots/prd/closed-log-1280.png | check 8 | Severity: low | sure | The visible log shows bids 9 through 7 without indicating that the list is an excerpt.
- verify-leica | 390 | .pod/screenshots/prd/verify-leica-390.png | check 7 | Severity: low | sure | The result omits the explanation of verification coverage shown on the Technics result, leaving the scope of the passing checks unclear.
- verify-leica | 1280 | .pod/screenshots/prd/verify-leica-1280.png | check 7 | Severity: low | sure | The result omits the explanation of verification coverage shown on the Technics result, leaving the scope of the passing checks unclear.
- verify-pending | 390 | .pod/screenshots/prd/verify-pending-390.png | check 7 | Severity: low | sure | The pending row reads “Outside fingerprint matches,” which can look like a result when skimming the checklist.
- verify-pending | 390 | .pod/screenshots/prd/verify-pending-390.png | check 8 | Severity: low | sure | The screen lists the checks without identifying the auction being checked.
- verify-pending | 1280 | .pod/screenshots/prd/verify-pending-1280.png | check 7 | Severity: low | sure | The pending row reads “Outside fingerprint matches,” which can look like a result when skimming the checklist.
- verify-pending | 1280 | .pod/screenshots/prd/verify-pending-1280.png | check 8 | Severity: low | sure | The screen lists the checks without identifying the auction being checked.
- verify-mismatch | 390 | .pod/screenshots/prd/verify-mismatch-390.png | check 8 | Severity: low | sure | The screen lists the failed check without identifying the auction it applies to.
- verify-mismatch | 1280 | .pod/screenshots/prd/verify-mismatch-1280.png | check 8 | Severity: low | sure | The screen lists the failed check without identifying the auction it applies to.
- paid-order | 390 | .pod/screenshots/prd/paid-order-390.png | check 8 | Severity: low | sure | The receipt shows the amount and payment reference without naming the lot the buyer paid for.
- paid-order | 1280 | .pod/screenshots/prd/paid-order-1280.png | check 8 | Severity: low | sure | The receipt shows the amount and payment reference without naming the lot the buyer paid for.
- order-expired | 390 | .pod/screenshots/prd/order-expired-390.png | check 7 | Severity: low | sure | The notice names no lot, and its only content action says View profile without identifying whose profile.
- order-expired | 1280 | .pod/screenshots/prd/order-expired-1280.png | check 7 | Severity: low | sure | The notice names no lot, and its only content action says View profile without identifying whose profile.
- seller-list | 390 | .pod/screenshots/prd/seller-list-390.png | check 3 | Severity: low | sure | Row actions alternate between sitting below the details and at the right edge, so their position changes as the seller scans the list.
- seller-form | 390 | .pod/screenshots/prd/seller-form-390.png | check 6 | Severity: low | sure | Preview listing is below the first screen at the foot of the long form.
- seller-form | 390 | .pod/screenshots/prd/seller-form-390.png | check 8 | Severity: low | sure | The prefilled example title is cut off at the right edge of the field.
- seller-edit | 390 | .pod/screenshots/prd/seller-edit-390.png | check 3 | Severity: low | sure | Preview listing touches the separate Cancel listing action.
- seller-edit | 390 | .pod/screenshots/prd/seller-edit-390.png | check 6 | Severity: low | sure | Preview listing and Cancel listing sit below the first screen at the foot of the long form.
- seller-edit | 390 | .pod/screenshots/prd/seller-edit-390.png | check 7 | Severity: low | sure | The photo field says “No file chosen” without showing which photo is attached to the existing listing.
- seller-edit | 390 | .pod/screenshots/prd/seller-edit-390.png | check 8 | Severity: low | sure | The prefilled example title is cut off at the right edge of the field.
- seller-edit | 1280 | .pod/screenshots/prd/seller-edit-1280.png | check 3 | Severity: low | sure | Preview listing touches the separate Cancel listing action.
- seller-edit | 1280 | .pod/screenshots/prd/seller-edit-1280.png | check 7 | Severity: low | sure | The photo field says “No file chosen” without showing which photo is attached to the existing listing.
- seller-form-error | 390 | .pod/screenshots/prd/seller-form-error-390.png | check 6 | Severity: low | sure | After correcting the title at the top, the seller must scroll through the entire form again to reach Preview listing.
- seller-live | 390 | .pod/screenshots/prd/seller-live-390.png | check 8 | Severity: low | sure | The listing counts 12 bids and shows only the most recent bidder, with no visible route to the rest of the history.
- seller-live | 1280 | .pod/screenshots/prd/seller-live-1280.png | check 8 | Severity: low | sure | The listing counts 12 bids and shows only the most recent bidder, with no visible route to the rest of the history.
- rate-buyer | 390 | .pod/screenshots/prd/rate-buyer-390.png | check 8 | Severity: low | sure | The prefilled buyer review praises the listing photos and description, repeating the seller-directed comment from the other rating form.
- rate-buyer | 1280 | .pod/screenshots/prd/rate-buyer-1280.png | check 8 | Severity: low | sure | The prefilled buyer review praises the listing photos and description, repeating the seller-directed comment from the other rating form.
- admin-home | 390 | .pod/screenshots/prd/admin-home-390.png | check 3 | Severity: low | sure | The Listings heading sits closer to the invite and admin-log buttons above it than to the listing it labels.
- admin-home | 1280 | .pod/screenshots/prd/admin-home-1280.png | check 3 | Severity: low | sure | The Listings heading sits closer to the invite and admin-log buttons above it than to the listing it labels.
run-role: sections judged: browse=ba99821c6de6 catalog-page-2=8f072149ccf0 featured-porsche=7acd4a2f87fb featured-rolex=ea8c9a7ac1c1 featured-eames=af70f7fe1066 featured-porsche-detail=3faa06120a08 featured-rolex-detail=4f6f97f15f10 featured-eames-detail=14ed91e55d3a nikon-detail=c71b32a7887c hasselblad-detail=f5c1e58a7fc8 search-results=a11dfa064bd2 empty-results=a829e749df27 ending-soon=4aadcdb0c01c scheduled=e7e45f3e41ee scheduled-lot=29ef75447392 closed-catalog=09536812eaab unsold-lot=37811a32dc4b cancelled-lot=c51acc535c2d public-profile=e826ca21b1b5 profile-empty=694b4810c043 sign-in=1adcd10a906a sign-in-paused=e738c2c5151f sign-in-invalid=24c895d010c5 reset-request=8a9e6a64f0d6 reset-sent=206c0b8ffe78 reset-invalid=5c38178d1b5a reset-new=42229a438bc4 sign-up=e9a47ad9b7be invite-invalid=cd0038d7db0d sign-up-error=0a4588685570 confirm-email=0ae9ea5c3b8e read-failure=858b1c9c56f7 visitor-lot=ab8839749205 bid-recovered=0b44fc0982ff lot-photo=5b0d6a617212 bidder-browse=af3486f12e96 bid=6c4d118ade5d bid-invalid=a02b440078d0 bid-minimum-changed=adc7432b30cd bid-review=fb49fccbd421 bid-pending=f256fe3776df bid-failed=8938f87e5c9a bid-ended=94db3947e075 bid-accepted=4ed50fa98f06 bid-outbid=f4e51ded2fca extended-live=f67e9ca4bde8 reconnecting=baf812a4adc6 leica-closed=79665706631f watchlist=e65e794e1401 watchlist-empty=3e04cd16510d my-bids=2b8407221c20 my-bids-empty=aa787ba2279c settings=492c08fc5503 settings-saved=32bba1968668 suspended=956dc6cf1aba delete-blocked=b9af91faa879 delete-confirm=53eb61d3ebb7 delete-done=8c4a65766e97 verify=cd06c21f56ef receipt-unknown=53e439579e19 receipt-malformed=674a145d336a receipt-search=94f17aae8901 live-receipt=b0bd8326ebd6 new-live-receipt=f10b9933b363 live-log=1b5d3c77e033 closed-result=fdf1495c046f verify-closed=49362b5a4cde closed-log=b181d1a86d7e external-record=9f9663814e01 verify-leica=d1b050c0cb17 leica-closed-log=c720ce9a3bc8 verify-pending=8b0c2572b397 verify-mismatch=533030798371 verify-unsold=e6fce0f60512 unsold-log=ae2425461544 verify-cancelled=311b1a160f23 cancelled-log=66c66d54125f winner-order=6c986e52182e checkout=54397d7fbf16 checkout-cancelled=208a02855f12 payment-failure=f3a0a3638874 paid-order=7fe4e638714d order-expired=059bb8f830b7 rate-seller=040cfef46983 rating-error=1d7d8f077fa1 rating-saved=9b2c696fcde4 seller-list=4a38170411ab seller-list-empty=17f33ecacbb1 seller-form=42e090eb5ea0 seller-edit=e012180c7131 seller-form-error=d228e0f4ce3a seller-preview=81025769d78b seller-published=b33bc620bb7d seller-cancel=75a178821c97 seller-cancelled=05eb7a6f0f40 seller-live=42eed0579665 seller-order=157d2f52faba seller-order-unpaid=7b5ae49332d7 rate-buyer=13d1ff2b2a29 seller-rating-saved=44d6155e8b18 admin-home=789a3f5f53ce admin-invite=17f28ee66484 admin-invited=469d2f3a6cab admin-invite-limit=1bd7044b25b0 admin-remove=aec26f59662d admin-reason-error=676ed2487c3f admin-removed=924dc166cd60 admin-suspend=f2344bf3b800 admin-restore=54ff5457efdc admin-rating=69833546d5c5 admin-log=066c0ed1225b email-invite=64114b21cd88 email-confirm=24e904767d02 email-reset=f0164c3787ba email-outbid=7336fa1d3517 email-ending=0f194d739f12 email-won=1bb1be30c6c5 email-lost=533c61dfc5ed email-sold=6f6b43ab0739 email-unsold=246fc8303809 email-paid=787249821f3b email-unpaid=a3da0f61c849 email-removed=fda8d54a9012
