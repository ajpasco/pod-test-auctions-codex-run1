# Lotline mockup review

Round 9, headless Chromium, 390 and 1280 CSS pixels. All 194 sections, including 12 emails, were visible, uniquely identified and reachable from the opening links with scripts disabled. Captured 388 images, reviewed the changed screens in contact sheets and verified all 1,164 gallery links and image references. No external requests with scripts off or on, broken images, page overflow or role switch. Geist loaded locally alongside 16 original placeholder illustrations. The supplied design has no preset token file, so the preset comparison did not run.

## Design checks

- No cards or tiles without a purpose in the catalog, watchlist, forms, reviews or receipts.
- No oversized headings found.
- No decorative gradients found.
- The catalog, lot dialogs, forms, logs, results and emails have distinct layouts.
- At 390 px the navigation collapses to a menu and the primary bid and preview controls are within reach.

## Interaction checks

With scripts enabled at both widths, checked the following paths.

- BUG-1. The listing title is clear of the toolbar and receives input in seller-form, maya-seller-form, seller-edit, seller-form-error and seller-upload-error. Tested the label while scrolling from 0 to 250 px, including the 190 px overlap case.
- BUG-2. Raising on the extended Leica retained $2,925.00, 20 bids, two minutes left, a 7:07 PM end and the $3,000.00 accepted maximum. The recovered and changed-minimum paths retained a $3,100.00 entry through review and simulated confirmation at $2,900.00, 20 bids and a 7:07 PM end. The outbid email now opens the $3,025.00 state. Its log shows bid 21 taking the lead from bidder 24.
- BUG-3. Maya’s published lamp appears in her scheduled listings. Edit opens a prefilled lamp form, and confirming cancellation updates the listing and public view. The seller-cancelled Hasselblad has a public record with zero bids. Immediate publication opens a live Hasselblad row and public live lot at $275.00.
- BUG-4. Two distinct live receipts reach their own sealed entries. An empty check shows an inline error. Signed-out lookup after close found the same receipt code and opened bid 20 in leica-closed-log with its $3,000.00 maximum.
- BUG-5. The unpaid order opens Maya Chen’s profile with one unpaid order.
- BUG-7. The Porsche, Rolex, Eames, Hasselblad and Weekender reviews each show time left and each simulated confirmation names the selected lot.

With the dark preference and reduced motion enabled at 390, 768, 1280 and 1440 px, no sections overflowed horizontally. Review bid changed on hover and displayed a 3 px keyboard focus outline. Edit bid returned to the originating recovered form. The sample publication opened locally.

## Remaining findings

### Small inline links (BUG-6)
Severity: low
Category: visual

At 390 and 1280 px, inline links are 18 px high in visitor-lot, bid-recovered, bid, bid-invalid, bid-minimum-changed, extended-live, extended-raise, reconnecting, leica-closed, leica-outbid-live and leica-lead-change. Increase touch areas to 44 px.
