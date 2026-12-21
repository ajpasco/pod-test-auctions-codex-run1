# STR-12: Enter listing details and upload photos
Requirements: REQ-1, REQ-2, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(sell)/sell/, web/components/sell/ListingForm.tsx, web/components/sell/PhotoPicker.tsx, api/app/routers/listing_drafts.py, api/app/auctions/drafts.py, api/app/auctions/photos.py, api/app/jobs/photos.py, api/app/sample_data/drafts.py, api/tests/test_drafts.py, web/e2e/listing-form.spec.ts

## What

- A confirmed seller fills required title, description, category, price, duration and local start fields with the REQ-2 limits and messages.
- Select 1–8 JPEG, PNG or HEIC images up to 10 MB each. Scope uploads to the seller, validate decoded files in a worker and make approved WebP variants for preview.
- Keep valid selections and draft data through errors. Keep the Preview action clear of fields and errors at 390 px, including while the keyboard is active.

[Mockup](../docs/mockup.html#seller-form) · [seller form error](../docs/mockup.html#seller-form-error) · [seller upload error](../docs/mockup.html#seller-upload-error) · [unconfirmed sell](../docs/mockup.html#unconfirmed-sell)

## Out of scope

Publishing a listing.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Valid draft with photos | works | The draft retains entered values and shows the selected images in order. |
| A corrupt or oversized photo or ineligible seller | fails properly | Reject that upload or action with the applicable message. Other selections remain. |
| Start time near the seven-day limit or a local clock change | edge | Validate the local instant and permitted server window without losing the draft. |

## Notes

Needs STR-5.

REQ-12 AC3 still applies to permanent photo removal. The first click asks for confirmation. Cancel keeps the photo. Only confirmation may delete it and update the saved draft. Keep the Start now removal checks and the original identical-image fixture. Verify scheduled reload and distinguishable image order separately. Keep the other draft fields unchanged when the last photo is removed.
