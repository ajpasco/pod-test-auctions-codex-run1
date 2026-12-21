role: batch-review
story: access
provider: codex
model: gpt-6.2-astra
effort: high
sandbox: read
started: 2026-12-21T19:58:45Z
finished: 2026-12-21T20:01:11Z
exit: 0
tokens: input=1736785 cached=1625333 cache_write=0 output=5262
turns: 1
cost_usd: 1.75
verdict: changes
commits:
tests:
screenshots:
---
fix — STR-5/7/38, web/components/auth/PrivateDocument.tsx:22. An account switch in another tab emits a session-change event. Settings and Audit ignore it, so returning focus can expose the previous account’s email, preferences or admin log. Hide private content until the current session is verified.
Severity: critical
Category: security

fix — STR-4/38, web/app/admin/invite/page.tsx:12. Back from Audit can restore the invitation confirmation, including the recipient’s email, after admin sign-out. The invite page lacks the restoration guard used by Audit.
Severity: critical
Category: security

fix — STR-5/9/10, web/app/(account)/confirm-email/page.tsx:17. Confirmation instructions always select the first live catalog result. Entering from another lot redirects the bidder’s return action to the wrong auction. Carry the originating lot ID through the instructions.
Severity: medium
Category: prd

fix — STR-10, BUG-121, api/app/auctions/search.py:24. Adding “camera” to one seeded description passes the example. Exact-token matching still misses other lots whose only matching term is “Cameras.”
Severity: medium
Category: prd

fix — STR-5/38, BUG-143, web/e2e/admin-audit.spec.ts:46 and web/e2e/join.spec.ts:213. Both fixtures reserve the same two IPv6 ports. Prior QA recorded both tests failing with two workers. Allocate distinct ports.
Severity: medium
Category: test
