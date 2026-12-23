role: batch-review
story: listings
provider: codex
model: gpt-6.3-astra
effort: xhigh
sandbox: read
started: 2026-12-23T06:49:52Z
finished: 2026-12-23T06:55:35Z
exit: 0
tokens: input=4860983 cached=4590451 cache_write=0 output=7866
turns: 1
cost_usd: 4.32
verdict: changes
commits:
tests:
screenshots:
---
fix — STR-6/STR-12, web/lib/api.ts:245, web/components/sell/ListingForm.tsx:169. Resetting another account’s password in a second tab reloads Sell, erasing unsaved edits despite a valid seller session. Conceal and reverify ownership before clearing fields.
Severity: critical
Category: data

fix — STR-12/STR-13, web/components/sell/ListingPreview.tsx:248, api/app/auctions/publish.py:224–231. After a committed publication loses its reply, Edit discards the retry version and requests deleted thumbnails. Reconcile publication before editing.
Severity: medium
Category: core-flow
Workaround: Retry Publish listing before editing.

fix — STR-7/STR-11/STR-12, web/lib/features.ts:28, web/components/auth/AccountBar.tsx:46. Settings and Watchlist omit Sell despite approved navigation. web/e2e/preferences.spec.ts:314 enforces its absence.
Severity: medium
Category: prd
Workaround: Open Sell from Browse.

fix — STR-13, api/alembic/versions/0010_listing_publication.py:61. No automated regression verifies downgrade refusal preserves publication receipts and photos.
Severity: medium
Category: test

fix — STR-12/STR-13, stories/BUG-217.md:2. README.md:51 now lists drafts. Mark fixed.
Severity: low
Category: prd

founder — STR-12, checks/lint:11–12. Approved BUG-214 exception excludes only CVE-2026-137940. ImageMath is unused.
Severity: medium
Category: deploy

founder — STR-12, checks/test:37. Restores two-photo fixtures after database reset.
Severity: medium
Category: test

Static review confirmed BUG-219, BUG-223, BUG-224 and BUG-226 repairs. Tests preceded implementation. No invalid locked-test changes remain.
