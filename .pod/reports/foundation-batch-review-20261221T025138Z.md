role: batch-review
story: foundation
provider: codex
model: gpt-6.2-astra
effort: high
sandbox: read
started: 2026-12-21T02:51:40Z
finished: 2026-12-21T02:54:00Z
exit: 0
tokens: input=1663554 cached=1536355 cache_write=0 output=4719
turns: 1
cost_usd: 1.82
verdict: changes
commits:
tests:
screenshots:
---
fix — STR-0/2, web/lib/env.ts:33. Hosted configuration accepts a remote HTTP API origin. Sign-in then forwards passwords and session cookies in plaintext. Require HTTPS for off-host credential traffic.
Severity: critical
Category: security

fix — STR-0/1/3, api/alembic/versions/0001_baseline.py:63. With empty marketplace tables, downgrade to base can pass the 0003 guard and erase pending jobs and populated baseline records. Guard the destructive downgrade transactionally.
Severity: critical
Category: data

fix — STR-0/1/8, api/app/dev.py:71. The 100,000-row proof seed populates `proof_listings`. Browse queries `listings` joined to `auctions`, so the proof misses the advertised workload.
Severity: high
Category: prd

fix — STR-0/8, BUG-33, web/e2e/browse.spec.ts:88. Retry fixtures also bind reserved port 54329 at base 54320 or 54321. Include both in the port-isolation fix.
Severity: medium
Category: test

founder — STR-0/1/8, checks/test:35. Resets and reseeds before Playwright.
Severity: medium
Category: test

founder — STR-0, checks/lint:7. Defines lint and security checks.
Severity: medium
Category: test

founder — STR-0, checks/types:7. Enforces typing and API contract checks.
Severity: medium
Category: test

founder — STR-0, .github/dependabot.yml:2. Enables weekly updates.
Severity: low
Category: deploy

founder — STR-0, release.config:2. Every API change triggers backup.
Severity: high
Category: deploy

set aside — STR-8, api/app/auctions/catalog.py:46. Expiry changes pagination membership. REQ-6 guarantees distinct pages for unchanged results.
Severity: medium
Category: prd
