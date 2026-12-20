# Lotline

## Founder's words

Build Lotline, the invite-only live auction app described in these files. Bidders can set a maximum, follow the price live, pay in test mode and verify the result. Sellers, admins and signed-out visitors also use the app.

- Product requirements and proof tests in `idea/prd.md`.
- Technical choices in `idea/tech-spec.md`. The founder's picks are Medium, Next.js with TypeScript, FastAPI with Python, PostgreSQL and full tests on GitHub.
- Founder's bidder mockups and visual system in `idea/mockup-spec.md`. Use the Lotline look, Geist and the supplied colors. Use the production bidding rules for the working app.
- Sample live lot record in `idea/lotline-1268.json`.

> No host: ignore Render in the tech spec; build it to production standards and I will handle deployment. Another build of this app runs on this computer (Docker project lotline, PostgreSQL on 127.0.0.1:54329); make your own database, separate from it.

Account deletion waits until active bids, listings and outstanding orders are resolved. The founder answered “Yes, use your recommendation.” After that, remove personal data and unlink bids while preserving the public log.

Current directions for all work on this project, including every author and reviewer:

> don't use my connected accounts or apps for this project (ChatGPT Sites or any other connector), and don't open the demo linked in idea/mockup-spec.md. Work only from the files in idea/ and this repository.

> remove what came from that site

> design from idea/mockup-spec.md's text with placeholder images. The Geist font installed from npm can stay.

Use only the written design specification and original offline placeholder images. The old site artwork, site font, site reference and all links to those files are withdrawn. This supersedes earlier requests to match site assets. Do not retrieve or reuse them, even from prior revisions, or use an external service for placeholders.

> Then fix the five medium issues and the profile link now, as you recommend; lows go on the bug list.

The chosen mockup fixes are BUG-1 through BUG-5 and BUG-7. These cover listing toolbar visibility, current bids and timers, published and cancelled listing destinations, matching public receipt histories and empty input, the expired order's buyer profile, and usable confirmation on all five additional lots. Keep BUG-6 and BUG-8 through BUG-11 on the backlog.

The founder set the following priorities for the follow-up findings.

> Fix the critical and high ones; lows go on the bug list.

> I approve the PRD and the mockup.

> Use what my tech spec says. Tier: Medium, as you recommend.

> I approve the technical plan.

## Users

| User | Goal |
| --- | --- |
| Bidder | Find and watch lots, set a private maximum, follow their position, pay in test mode, rate the seller and verify the result. |
| Seller | List an item, follow the auction, see the sale and payment status and rate the buyer. The same account can buy and sell. |
| Admin | Control invitations and moderate listings, accounts and ratings with an auditable record. |
| Signed-out visitor or auditor | Browse and search auctions and profiles, read public logs and verify closed results. |

## Journeys

- **JRN-1 · Join and manage an account.** Open the invite email, enter a display name, email and password twice, confirm the email and land signed in on Browse. Returning users sign in or request an emailed password reset, set the new password twice and sign in. In settings, change email preferences, sign out or confirm account deletion. If deletion is blocked, settings explains what must resolve first. (REQ-1, REQ-7, REQ-12, REQ-14)
- **JRN-2 · List an item.** Open Sell, enter the title, description, category, photos, starting price, duration and start time, then preview and publish. On My listings, follow scheduled, live and completed lots. From My listings, edit an eligible listing or open its cancellation confirmation before the first bid. Follow the order after a sale. (REQ-2, REQ-4, REQ-5, REQ-8, REQ-12, REQ-13)
- **JRN-3 · Find and bid on a lot.** Browse or search, filter and sort, then open a live lot with a photo, price, countdown and history. Watch it from the catalog or detail and revisit it in Watchlist. Enter and review a maximum, confirm once and receive a copyable receipt. Follow the position in the lot and My bids. Open the affected lot from an outbid email. (REQ-3, REQ-5, REQ-6, REQ-7, REQ-10, REQ-12, REQ-13)
- **JRN-4 · Follow an extended close.** Watch an accepted late bid extend the end and see the new countdown within a second. If disconnected, wait for the current state to return. After the final end, see the result in place of the bid form. A late submission gets an ended message. (REQ-3, REQ-4, REQ-5, REQ-12)
- **JRN-5 · Win, pay and rate.** Open the outcome email, see the final price and payment deadline, and complete test checkout. Buyer and seller see the paid order and can rate one another once. The public profile shows ratings and the unpaid order count. A missed payment deadline closes checkout and notifies the seller. (REQ-7, REQ-8, REQ-9, REQ-12, REQ-13)
- **JRN-6 · Check an auction.** Open Verify from navigation, the lot or a bid receipt. Paste a code or pick a saved receipt to find the entry. For a closed auction, run the browser checks, inspect the public result and outside record, and optionally save the log for the independent verifier. A missing code or failed check leaves the evidence available. (REQ-10, REQ-12, REQ-13)
- **JRN-7 · Moderate the marketplace.** Invite a user by email. Find a listing, supply a removal reason and confirm. If it has bids, cancellation is public and bidders get an email. Suspend or restore an account and remove abusive ratings through the admin view. Review the admin log. (REQ-7, REQ-9, REQ-11, REQ-12)

## Core flow

A bidder finds a live auction, sets a private maximum, follows the live price and position through any extensions, wins, pays within 48 hours in test mode, then checks the result and their receipt. JRN-3 starts the flow, which continues through JRN-4, JRN-5 and JRN-6.

## Requirements

### REQ-1 · Invite-only accounts

- **AC1.** An unused invite expires after seven days and can register its invited email once. An invalid, used or expired link shows “This invite is unavailable. Ask for a new invite.”
- **AC2.** Display name is required, unique, 2–30 letters, digits or spaces, and contains at least one letter or digit. Show “Enter a display name” if empty, “Use 2–30 letters, numbers or spaces” if invalid, and “This display name is taken” if used. Email is required, unique, up to 254 characters in email-address format, and must match the invite. Show “Enter your email,” “Enter a valid email address,” “Use the email on your invitation” or “This email is already registered,” as applicable.
- **AC3.** A new or reset password requires two matching entries, 12–128 characters each. Preserve the form on errors and show “Enter a password,” “Use 12–128 characters,” “Repeat your password” or “Passwords must match” beside the applicable field. Until the user follows the confirmation link, show “Confirm your email before bidding or selling” on those actions.
- **AC4.** Sign-in requires email and password with the same input limits. Invalid credentials show “Email or password is incorrect.” Five incorrect passwords for an email in 15 minutes pause sign-in for that email for 15 minutes and show “Too many attempts. Try again in 15 minutes.” A session expires after 30 days. Sign-out revokes it on the server and returns to Browse.
- **AC5.** A reset request accepts the same required email format and always shows “If an account exists for this email, we sent a reset link.” The link expires after one hour and stops working after use. An invalid or expired link shows “This reset link is unavailable. Request a new one.” After reset, prompt the user to sign in.

### REQ-2 · Listings

- **AC1.** All fields are required. Title accepts 1–80 characters and description 1–2,000. Show “Enter a title of up to 80 characters” or “Enter a description of up to 2,000 characters” if either is missing or over its limit. Category is a single fixed value from Cars, Watches, Furniture, Cameras, Audio or Other. An empty or unknown value shows “Choose a category.”
- **AC2.** Accept 1–8 photos in JPEG, PNG or HEIC, each up to 10 MB. Show “Add 1–8 photos” for an invalid count and “Use JPEG, PNG or HEIC, up to 10 MB each” for an unsupported or oversized file. Keep the other selections if one fails.
- **AC3.** Starting price accepts USD with at most two decimal places, from $1.00 to $10,000.00. Show “Enter $1.00–$10,000.00 with up to two decimal places.” Duration must be 1, 3, 5 or 7 days. Show “Choose 1, 3, 5 or 7 days.” Start is now or a valid future local date and time within seven days. Show “Choose now or a date and time within the next 7 days.”
- **AC4.** The preview shows the seller’s selected photos and entered description alongside the title, category, starting price and auction schedule, in the buyer-facing lot layout. The seller can return to editing before publishing. Publishing with Start now shows the lot as Live in My listings and opens bidding on the public listing linked from the confirmation. Publishing with a future start shows Scheduled in both places. Listings display exactly one of Scheduled, Live, Sold, Unsold or Cancelled. Closing without a bid produces Unsold and no order.
- **AC5.** My listings gives the seller access to Edit and Cancel for eligible listings. Edit opens the listing’s current fields and Cancel opens a confirmation naming the listing. Only the seller can edit or confirm cancellation before the first accepted bid. A change updates the public listing. A cancellation removes the lot from active results and leaves its direct public record labelled Cancelled. If a bid wins the race against the edit or cancellation, show “This auction has a bid. Editing and cancellation are locked.” Once a bid exists, only an admin can cancel.
- **AC6.** My listings shows the seller their own listings, status, public bid information and any order. The live listing view provides a visible Bid history control that shows earlier accepted bids for that lot by auction-specific bidder pseudonym. It uses the same sealed history as the public view.

### REQ-3 · Automatic bidding

- **AC1.** A confirmed bidder sets a required positive USD maximum with up to two decimal places. Its ceiling is $999,999,999.99. The form shows the minimum and increment, pre-fills an eligible amount and offers plus and minus by one step. Empty or malformed input shows “Enter a maximum in USD with up to two decimal places.” Amounts outside the allowed range show the current minimum and ceiling. A changed minimum at confirmation keeps the entry, shows the updated price, minimum and time left, and asks the bidder to review again.
- **AC2.** An increment is $0.50 below $10.00, $1.00 from $10.00 to $99.99, $5.00 from $100.00 to $999.99, and $25.00 from $1,000.00. A new maximum must be at least the current price plus the increment at that price. An existing bidder must increase their previous maximum. A leader can raise their own maximum without changing the price.
- **AC3.** Compare only each bidder's highest accepted maximum. The greatest wins, and the earlier accepted bid at that maximum wins a tie. With a single bidder the price stays at the starting price. With two or more bidders it is the lesser of the leader’s maximum and the next-highest bidder’s maximum plus the increment at that second maximum. The app raises the price only as far as needed under these rules.
- **AC4.** The server refuses a seller bidding on their own lot and creates no log entry. Signed-out, unconfirmed and suspended users cannot bid. Accepted bids cannot be withdrawn or lowered.
- **AC5.** Review shows the selected lot, its current public price and time left, and the bidder's private maximum as the most they could pay. Edit returns to that lot and restores the input. Confirm is available for an eligible bid, submits it for the same lot and disables while pending. An accepted bid increases the count once and shows a copyable receipt, public price, private maximum, position and any extension. Each accepted bid has its own receipt, including a bid that is immediately outbid. Duplicate submission of the same bid returns its original outcome and receipt.
- **AC6.** My bids includes every auction the account entered. It labels each Leading, Outbid, Won or Lost as applicable and identifies cancellations. Own bid position and private maximum are shown only to that bidder while the lot is live.

### REQ-4 · Extended close

- **AC1.** An accepted bid with two minutes or less remaining changes the end to two minutes after server acceptance. This repeats without limit, including at a tie or on a leader's accepted increase.
- **AC2.** The server clock governs acceptance. A bid must be accepted strictly before the effective end. At or after the end show “This auction has ended” and issue no receipt.
- **AC3.** Each auction closes once, within one second of its effective end during service, including rolling restarts. If closing is unavailable across the deadline, the deadline still bars bids and the close is recorded once within one second of recovery. Order creation and notifications happen once.
- **AC4.** The closed lot replaces bidding with its winner pseudonym and final price under REQ-3, or displays Unsold or Cancelled. An unsold result states that there were no bids. Standalone result pages keep the outcome and any verification actions together, with the lot photo alongside them on desktop and below them on phones.

### REQ-5 · Live updates

- **AC1.** Every connected view shows the same price, bid count and end time within one second of change and without reload. The bidder's private “You’re winning” or “You’ve been outbid” updates within the same interval.
- **AC2.** On connection loss, show “Reconnecting,” label any displayed price, bid count, time left and minimum as last seen, and disable bid review and confirmation while refreshing. Restore current values and position automatically after reconnection before re-enabling bidding. Retain the draft and require fresh review if the amount is no longer eligible. After reconnecting or an increase in the minimum, review and confirmation carry forward the latest public price, bid count, effective end, countdown and entered maximum.
- **AC3.** When a bidder opens the form to raise an accepted maximum, show the latest public price, bid count, end time and time left together with their last accepted maximum. The new entry and its review use the same lot and current state, including any extension.

### REQ-6 · Search and browse

- **AC1.** Browse defaults to Ending soonest. A search accepts optional text up to 100 characters and matches lot titles, descriptions, categories, lot numbers and public locations where supplied. Show “Use 100 characters or fewer” if over the limit. Category is optional and uses REQ-2. Live, Ending soon (within one hour), Scheduled and Closed are available views or filters. All four choices are visible with filters collapsed at 390 px. Price bounds are optional, each $0.00–$999,999,999.99 in USD with up to two decimals. Show “Enter a valid USD price” for invalid bounds and “Enter a maximum at least as high as the minimum” for reversed bounds.
- **AC2.** Sort by ending soonest, newest, most bids, lowest price or highest price. Results show up to 24 per page with previous and next controls where applicable for both visitors and signed-in bidders. Pagination preserves the signed-in bidder’s watch state. Consecutive pages contain distinct lots for the same result set. Clear filters restores the default view. Empty results show “No auctions match. Try fewer words or another category.”
- **AC3.** The unfiltered live catalog includes the supplied featured lot treatment with manual carousel controls. On desktop, a continuous lot photo sits behind the featured title, current bid and countdown. Search and closed views omit featured placement. Cards show the individual lot’s photo, title, public price, bid count, time left and the watch action where allowed. A countdown below 15 minutes uses a red badge with a readable time and accessible urgency text.
- **AC4.** At 741 px and wider, lot detail opens over the catalog in a scrollable overlay up to 970 px wide with a visible close control. Its lot photos, zoom and description sit alongside the bid information. Zoom enlarges the photo for inspection. The listing photos and zoom remain available when an auction is extended or closes. At 740 px and below, photo, bidding and description stack in that order. At 390 × 844, keep the first live lot names and prices visible with filters collapsed and keep Review bid visible even with an inline validation message. Catalog shows four columns at 961 px and wider, three at 741–960 px and two at 390–740 px. The catalog header uses a search icon at 740 px and below. Featured content stacks at 670 px and below. Modal controls have accessible labels, visible keyboard focus, Escape dismissal and reduced-motion support.

### REQ-7 · Watchlist and email

- **AC1.** A signed-in user can watch or unwatch any auction from a card, featured slot or detail without opening it or reloading. Saved lots use filled hearts and expose the pressed state to assistive technology. Those controls share the same saved state and Watchlist survives reload. An empty watchlist points to Browse.
- **AC2.** Send invite, email confirmation and password reset messages for JRN-1. Send an outbid email when a competing bid takes the lead from the recipient, one ending-within-an-hour reminder per auction to users watching or bidding, and won, lost, sold, unsold, payment received, unpaid and listing removed emails to the affected users. Lot and order emails link to the affected record. An outbid email opens the same lot at the current state, with the competing bid in its history.
- **AC3.** An event generates each applicable recipient email once, even with retries. Preferences allow opting out of outbid, ending soon, lost, unsold and payment received notifications. Won, sold, listing removed, unpaid-order and account access messages are required.

### REQ-8 · Payment in test mode

- **AC1.** A sold auction creates one order with its final price and a 48-hour deadline from close. Only its winner can open test checkout during that period. The buyer and seller see the order as Awaiting payment, Paid or Unpaid. Checkout shows the test-mode label and total. Payment cancellation, decline or provider error keeps the order open until the deadline and gives the buyer a retry path.
- **AC2.** The app records a confirmed on-time payment once, even if the provider repeats the event. At expiry an unpaid order transitions to Unpaid and the seller gets the required unpaid-order email. The unpaid order links to its buyer’s public profile, which counts that buyer’s unpaid orders. A repeated event changes neither the order totals nor the count. A late provider report for a payment confirmed by the provider before the deadline is reconciled once.
- **AC3.** Record a 5% seller fee rounded to the nearest cent, with half cents rounded up, and the final price less that fee as the seller amount. Show the breakdown to the seller. No payouts occur in this version.
- **AC4.** The provider handles card fields. The app receives and stores the payment reference and order data. Card details never reach the app.

### REQ-9 · Ratings

- **AC1.** After payment, the buyer and seller can each submit one rating of the other. Stars are required, an integer from 1 to 5. Show “Choose 1–5 stars” if missing or invalid. A plain-text comment is optional, up to 500 characters. Show “Use 500 characters or fewer” if too long.
- **AC2.** The public profile shows the display name, ratings average, count and latest 20 visible comments, or “No ratings yet.” Users cannot edit or delete ratings. Admin removal updates public stats and comments and is logged.

### REQ-10 · Public logs and verification

- **AC1.** Opened, accepted bid, extended, closed and cancelled events appear in the append-only public log in sequence. Each entry links to the previous fingerprint. The history can display newest first and the downloadable log retains canonical order. Each bidder uses an auction-specific pseudonym such as Bidder 15. The log omits display names, emails and account identifiers.
- **AC2.** Live log entries and live JSON exports carry sealed fingerprints. Maximums and salts are withheld from those views and from the seller. Closed sales disclose the maximums and salts under their pseudonyms, preserving the original entries. Cancelled auctions preserve the sealed entries and withhold maximums and salts from the public log and its export.
- **AC3.** For a closed auction, browser verification and the separate open-source verifier agree on each check. They verify intact ordered entries, matching reveals, winning bidder and price under the rules, absence of late bids, seller exclusion and agreement with the independently published final fingerprint. Show individual pass or fail results, or a pending status if the outside record is unavailable. Cancelled results check the public record and cancellation, with reveal, winner and price checks marked inapplicable.
- **AC4.** Verification results for sold, unsold and cancelled auctions link to the matching public log, JSON export and outside record when published. The cancellation log shows its recorded cancellation event. The outside record screen shows the full published fingerprint and links to its publication. Every closed auction's final fingerprint is published outside the app. If a check fails, show “Check failed” and keep the log available.
- **AC5.** A receipt contains its sequence number, hyphen and first 12 fingerprint characters. Signed-out visitors can paste a code for a live or closed auction. Signed-in bidders can also choose a saved receipt. A code accepts 1–20 sequence digits and 12 hexadecimal characters, at most 33 characters total. Show “Enter a receipt code” when empty, “Use a sequence number, hyphen and 12 hexadecimal characters” for invalid format, or “No matching receipt” for an unknown valid code. Show the message beside the field and retain the input. A match shows the entry number, recorded time and fingerprint check, and links to the public history containing that entry. The live match shows time to close and keeps competing maximums sealed.
- **AC6.** Verification explains its coverage. It checks recorded events and the result. It cannot establish whether accounts belong to the same person, whether all submitted bids were accepted, or who had service access to a live maximum.

### REQ-11 · Admin

- **AC1.** Only admins can invite by email, remove listings, suspend or restore accounts and remove abusive ratings. Invite email uses REQ-1 validation. The invite limit is 20 per admin per day. Show “Invite limit reached. Try again tomorrow” for an additional invite.
- **AC2.** Listing removal requires a plain-text reason of 1–500 characters. An empty or overlong reason shows “Enter a reason of up to 500 characters.” The confirmation and reason-error states show the lot name and the consequences of removal. For a scheduled or live listing with accepted bids, removal cancels it, adds a public cancellation event and sends a listing-removed email to bidders. Removing a completed listing from discovery preserves its settled order and public log.
- **AC3.** Suspension stops the account from bidding or selling while it is in effect and tells the user their account is suspended. Existing bids and orders remain valid. Restore returns access. Every admin action appends an audit entry visible to admins, including invite, removal, suspension, restoration and rating removal. Admins cannot edit the audit log or create, change or delete bids as admins.
- **AC4.** Before confirming rating removal, the admin can review the order, star rating, author, rated account and full comment, if present.

### REQ-12 · Failures and form behavior

- **AC1.** When an action fails or the server does not answer within 10 seconds, show “That didn’t go through. Try again.” Keep the user's input, prior selections and uploaded files as applicable. A specific validation or business-rule message takes precedence when its cause is known. On read failure show the same message and a retry action. Pending actions show a loading state and prevent duplicate confirmation.
- **AC2.** A bid appears accepted only on a confirmed acceptance from the server. A retry after an ambiguous response recovers the existing result if the bid was accepted. A refused bid never yields a receipt.
- **AC3.** Forms have visible field labels, mark optional values, show permitted formats and limits, and place errors next to the field. On phones, keep Preview listing visible on entry and place its toolbar clear of fields and errors during scrolling, keyboard focus and return to a validation state. Confirm irreversible actions before submission. Controls support keyboard use and visible focus, and mobile targets are at least 44 px on each axis.

### REQ-13 · Formats

- **AC1.** Display prices as USD with commas and two decimals, for example $1,234.50. Display dates and times in the viewer's zone with a 12-hour clock and zone label, for example Dec 20, 7:05 PM EST. Show countdowns like `2d 4h`, `2h 14m` or `12m 30s` under an hour. Prices and timers use tabular digits.

### REQ-14 · Account deletion and privacy

- **AC1.** A signed-in user can confirm account deletion after every auction with an active bid from the user has ended, every scheduled or live listing they own has ended, and every order where they are buyer or seller has reached Paid or Unpaid. An order blocks deletion while its status is Awaiting payment. Settings offers deletion confirmation as soon as no blocker remains. While blocked, show each applicable reason and links to the account’s own My bids, My listings or affected order. Repeat the eligibility check at confirmation.
- **AC2.** Accepted deletion ends sessions, removes personal data and breaks the association between the account and auction pseudonyms. Public log entries, pseudonyms and auction outcomes remain verifiable and unchanged. Retained marketplace records must not expose the deleted account's identity.
- **AC3.** Each user can read their own email, settings, private bid position and payment details. Admins can read email for account administration. Order details are visible to the buyer and seller as specified in REQ-8. Signed-out visitors can read public profiles, listings and pseudonymous logs. The server enforces ownership and role checks on read and write actions.

### REQ-15 · Production readiness and proof

- **AC1.** The mobile and desktop web app serves an invite-only US pilot with separate staging and production data. Development and test runs use an isolated datastore and resources. The founder handles deployment.
- **AC2.** Check permissions server-side on every action. Cap accounts at 20 bids per minute and admin invitations at 20 per day. Keep secrets out of source, logs and the browser, and passwords out of readable storage. Run dependency, secret and security scans on every change. Release with no high-severity findings.
- **AC3.** At the 95th percentile pages load within two seconds, bids return acceptance or refusal within 500 ms, and searches across 100,000 listings finish within one second. With 1,000 viewers on a single lot and 50 bids per second near close, every accepted bid persists and live updates still arrive within one second.
- **AC4.** Accepted bids survive restarts and releases. Take backups at least daily and prove restore before launch and monthly. Support reversible data migrations, zero-downtime releases and recovery from a bad release within ten minutes with no accepted bid lost.
- **AC5.** Provide a health check and alert the team on errors within five minutes. Operational logs may contain user IDs but otherwise omit personal data. Target 99.5% monthly pilot uptime.
- **AC6.** Run a private dry run before the public proof build. Publish the scripts and results, including failures, with the pod-works scorecard, cost and pull requests. Pilot success means no failed proof tests at launch, every closed auction verifies and at least one live invited-user event takes place.

## Out of scope

- Real payments, seller payouts, shipping, taxes, buy-it-now, reserves, sealed-bid auctions (planned for a later version), non-USD currencies, messaging, disputes, returns and recommendations.
- Native mobile apps, bulk listing, seller storefronts, ads, and detection of seller-controlled second accounts beyond what others can observe in the public record.
- The sample demo’s simulated bidder traffic, reset control, lot-specific increments, whole-dollar bid restriction and device-only verification are reference behavior. The production settings come from the requirements above.

## Must-haves

- **Accounts.** Single-use invitation and confirmed email, email/password sign-in, 30-day sessions, sign-out and email-based reset. A confirmed account can both bid and sell. Admin actions require admin permission. (REQ-1, REQ-11, REQ-14)
- **Data privacy.** Email is private to the user and admins. Listings, display names and ratings are public, while bids use per-auction pseudonyms. The service uses live maximums to bid and each bidder can see their own. Public viewers see sealed records until closing. Passwords are unreadable at rest, cards are handled by the payment provider and deletion removes personal links to the permanent public records. (REQ-8, REQ-10, REQ-14, REQ-15)
- **Where it runs.** US-focused mobile and desktop web app. Staging and production are separate. Deployment belongs to the founder. Local work uses its own database and isolated resources, leaving the existing Lotline Docker project and database on `127.0.0.1:54329` untouched. (REQ-15)
- **Production readiness.** Use the permissions, durability, monitoring, load, timing, backup and release targets in REQ-15 and pass the proof suite before pilot launch.

## Assumptions

- Use the written brand and bidder layouts with responsive Lotline surfaces, local Geist, the supplied palette and original offline illustrations for lot imagery.
- Use the payment provider’s test checkout and the supplied product choice of a public external repository for final fingerprints. The founder supplies the destination and test credentials during deployment preparation.
- The mockup uses local example publications and synthetic logs with matching receipts. Its interactive Leica confirmation demonstrates a $2,900.00 tie and a $3,000.00 winning maximum while the destination for production records is pending.
- Reveal maximums publicly under auction pseudonyms after a sale. Keep cancelled bids sealed because there is no winner or price to recompute. Keep the two-minute extension and disallow lowered maximums for this pilot. Revisit extension length only after the pilot if the founder requests it.
- Evaluate entry increments at the current price and settlement increments at the runner-up’s maximum. Enforce the source's opening minimum of starting price plus one increment, and round half-cent fees up.
- Treat the published end as binding through a complete outage and apply the one-second recording target upon recovery if it was impossible to record the close at the deadline.
- Use the category set and input ceilings in REQ-1, REQ-2, REQ-3, REQ-6, REQ-9, REQ-10 and REQ-11 for the pilot. A lot's supplied location can be searched and displayed without adding a seller location-entry field.
- Preserve completed orders and public records on moderation. Remove deleted accounts' personal data from marketplace views and records, while keeping aggregate outcomes and public auction pseudonyms.
- Honor the provider's confirmation time for delayed payment events. No payment can be initiated through the app after the deadline.
- Editing profile fields, undo and synchronization of private forms in multiple open tabs are outside the pilot. Add any of them later? Recommend leaving them out. Watch state follows the account and live auction data updates in all open views as specified.
- Use the sample Leica lot for the production-rule bidding example and keep the Porsche in the featured catalog. The Technics example settles at $775.00 using the $5.00 production increment.

## Published proof tests

| Proof | Passing result |
| --- | --- |
| Last-second rush | 200 bids from 50 accounts in the final second yield one correct winner, correct extensions and no bids after the final end. |
| Restart at the close (REQ-4, REQ-7, REQ-15) | In a rolling restart during service, the lot closes once within one second of its effective end. In a full outage spanning the end, no late bid is accepted and a single close is recorded within one second of recovery. Each run preserves accepted bids and produces exactly one order, one winner email and one seller email. |
| Seller bids on own listing | The server rejects the seller's bid and the log records no bid. |
| Repeated payment notification | Three deliveries of the same test-mode event record one payment and the fee and seller amount reconcile to the cent. |
| Altered log fixture | Both verifiers fail at the changed bid entry. |
| Account boundaries | Users are denied access to other users' private listing actions, orders, email and settings. Public listing reads remain available. |
| Load at close | 1,000 watchers and 50 bids per second in the last minute cause no accepted bids to disappear. Updates arrive within one second and 95% of bids return within 500 ms. |
| Search at scale | 95% of searches across 100,000 seeded listings return within one second. |
| Backup restore | Restore the prior nightly backup in a fresh environment and verify every restored auction log. |
| Rollback | Recover from a broken release within ten minutes with every accepted bid preserved. |
| Security scans (REQ-15 AC2) | Each change runs dependency, secret and security scans. The release has no high-severity findings. A review of client assets and operational logs confirms that secrets and readable passwords are absent. |
| Environments and access limits (REQ-1, REQ-11, REQ-15 AC1–2) | The invite-only pilot works on phone and desktop. Staging, production, development and test each use separate data. Boundary checks confirm the sign-in pause, the 20-bid-per-minute cap per account, the 20-invitation daily cap per admin and server-side permission checks for each action. |
| Page speed (REQ-15 AC3) | Under pilot load, 95% of page loads finish within two seconds. The close-load and search proofs cover the bid and search thresholds. |
| Backup cadence and migration (REQ-15 AC4) | Verify daily backups and a successful restore before launch and once each month. Apply, reverse and reapply the migration against isolated data and confirm the original records and accepted bids survive. |
| Release continuity (REQ-15 AC4) | During a release, continuous health, read and bid checks show no downtime and every accepted bid remains available. The rollback proof measures the ten-minute recovery target separately. |
| Monitoring and uptime (REQ-15 AC5) | The health check responds, a controlled error alerts the team within five minutes and inspection of operational logs confirms that they omit personal data apart from user IDs. Publish each pilot month’s measured uptime against the 99.5% target. |
| Pilot and published evidence (REQ-15 AC6) | Complete the private dry run before the public proof build. Publish the scripts and outcomes, including failures, with the scorecard, cost and pull requests. At launch every proof passes, every closed auction verifies and the pilot records at least one live event with invited users. |
