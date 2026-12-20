# STR-35: Remove or cancel a listing as an admin
Requirements: REQ-2, REQ-7, REQ-8, REQ-10, REQ-11, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/admin/listings/, web/components/admin/RemoveListing.tsx, api/app/routers/admin_listings.py, api/app/auctions/moderation.py, api/app/auctions/cancel.py, api/app/log/cancellation.py, api/app/notify/templates/listing_removed.py, api/app/sample_data/admin_listings.py, api/tests/test_admin_listings.py, web/e2e/admin-listing.spec.ts

## What

- An admin finds a lot, reviews the affected name and consequences and confirms with a plain-text reason of 1–500 characters.
- Under the lot lock cancel an open auction, record its public cancellation and append the admin audit. With accepted bids, send each bidder the required removal email linking to that lot.
- Hide a completed listing from discovery while keeping its settled order and direct audit evidence available.

[Mockup](../docs/mockup.html#admin-home) · [admin remove](../docs/mockup.html#admin-remove) · [admin reason error](../docs/mockup.html#admin-reason-error) · [admin removed](../docs/mockup.html#admin-removed) · [email removed](../docs/mockup.html#email-removed) · [cancelled log](../docs/mockup.html#cancelled-log)

## Out of scope

Admin changes to bids and cancellation by sellers after a bid.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Admin removes a live lot with bids | works | The public log has one cancellation, bids remain sealed, each bidder gets one required email and the audit identifies the action. |
| Non-admin or missing/overlong reason | fails properly | The action is refused. The reason error retains the lot name and consequences. |
| Admin removes a completed lot or races with close | edge | The committed state governs the action. The completed record, settled order and log remain intact. |

## Notes

Needs STR-3, STR-4, STR-16 and STR-21.

Use the named confirmation from [BUG-11](BUG-11.md).
