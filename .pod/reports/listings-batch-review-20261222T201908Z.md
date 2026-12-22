role: batch-review
story: listings
provider: codex
model: gpt-6.3-astra
effort: xhigh
sandbox: read
started: 2026-12-22T20:19:15Z
finished: 2026-12-22T20:25:44Z
exit: 0
tokens: input=5227667 cached=4932799 cache_write=0 output=9558
turns: 1
cost_usd: 4.71
verdict: changes
commits:
tests:
screenshots:
---
fix — STR-11, api/alembic/versions/0007_watch_operations.py:29. Downgrading to 0006 deletes receipts. After re-upgrade, replaying an earlier watch reverses a confirmed unwatch. Guard populated receipts under lock and test retention.
Severity: critical
Category: data

fix — STR-6/12, web/lib/api.ts:245, web/components/sell/ListingForm.tsx:169. Resetting another account’s password reloads the seller’s editor, losing unsaved edits despite a valid session. Conceal and reverify first.
Severity: critical
Category: data

fix — STR-13, docs/runbooks/migrations.md:58–65. Previous hosted binaries return 404 for persisted listing-photo URLs. Retain compatible photo routes throughout rollout and rollback.
Severity: high
Category: deploy

fix — STR-13, BUG-219, web/components/catalog/LotPhoto.tsx:10. QA observed broken images on 503 at 1280 and 390 px. Offer inline retry.
Severity: high
Category: visual

fix — STR-12/13, BUG-223, api/app/auctions/publish.py:227. After a lost reply, resizing to 390 px requests deleted thumbnails. Preserve previews and test post-commit response loss.
Severity: high
Category: visual

founder — STR-12, checks/lint:11–12. Approved BUG-214 exception suppresses only CVE-2026-137940. ImageMath is unused.
Severity: medium
Category: deploy

founder — STR-12, checks/test:37. Restores the two-photo fixture after database reset.
Severity: medium
Category: test

Static review. Tests preceded implementation. Both visual ratings follow guides/defects.md rule 3 and .pod/reports/STR-13-qa-20261222T051946Z.md, row 1.
