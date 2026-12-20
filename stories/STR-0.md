# STR-0: Production baseline
Requirements: REQ-12, REQ-13, REQ-14, REQ-15
Visible: no
Product: no
Files: README.md, .gitignore, .env.example, compose.yaml, release.config, bin/, checks/, .github/dependabot.yml, docs/design/, docs/runbooks/, web/, api/, tests/vectors/, load/

## What

- Scaffold the separate Next.js, FastAPI and worker processes with pinned Node LTS, Next.js 16.5 December security patch, Python 3.14, FastAPI 0.168.3, SQLAlchemy 2 and Procrastinate 3.5.3. Provide lockfiles and `bin/setup` with pinned uv installation, `uv sync --locked`, `npm ci`, checkout-specific PostgreSQL setup and migrations. Give dev, test, staging and production separate data and resource namespaces. Preserve the existing `lotline` Docker project and `127.0.0.1:54329`.
- Install project hooks through setup. Wire required GitHub `checks/test`, `checks/lint`, `checks/types` and the secret scan. Run pytest with real PostgreSQL and `uv run`, Python and Node shared vectors and Playwright headless Chromium with one documented engine setting. Each `checks/test` invocation reads `Full tests on:` in the spec. With GitHub selected, run the full suite locally and on GitHub. Only when `this computer` is selected and `GITHUB_ACTIONS=true`, skip slow E2E and print exactly “Slow tests skipped on GitHub; they run on this computer before each merge.”
- Enable Ruff and its S/B/ASYNC/DTZ rules, Ruff format, strict mypy, ESLint, strict TypeScript, OpenAPI regeneration comparison, pip-audit, npm audit, redacted Gitleaks and both `bin/rules` checks. Configure weekly Dependabot for both apps. Extract approved design CSS, serve local Geist with its license and share formatting, pending, retry and accessible form patterns.
- Provide a worked web/API/database example with stable contracts and two-account privacy coverage. Provide isolated local sample-data and sent-message inspection commands, explicit 100,000-listing proof seeding and a production refusal for local developer commands.
- Validate runtime settings per process, keep secrets out of code and public assets, and apply the CSP and security headers. Add web/API `/healthz` with API database readiness, worker heartbeat and shared redaction for request logs and Sentry web/API/worker errors. Compare retained IDs, links, amounts, sequence, timestamps and fingerprints after migration upgrade, downgrade and re-upgrade, and verify logs as each relevant table becomes available.
- Document purpose, audience, fresh-clone setup, environment names, start, checks, release and rollback in the README. Link operator runbooks for health, alerting, migration, backups and restore. Supply a fail-closed `bin/backup` hook that confirms the private object and checksum and prepare k6 and operational proof entry points. Use host-independent founder-operated release settings.

## Out of scope

Feature routes and domain schema, external provisioning, deployment and public pilot execution.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Fresh clone and worked example | works | Setup provisions isolated PostgreSQL, applies migrations, installs hooks and can run the documented checks and example. |
| Production setup with absent settings or a local developer command | fails properly | Startup fails on missing or placeholder required settings and production refuses sample seeding and sent-message inspection. |
| Another Lotline instance runs during setup and CI uses a separate database | edge | Each namespace retains its data. Account A cannot read account B’s worked example data, and fresh migration and retained-record checks run against the isolated test database. |
| Regression location changes | edge | Only the founder-owned local setting with GitHub Actions true skips slow E2E and prints the required message. |

## Notes

Needs none.

Use `release.deploy=no` for the founder-managed runtime and wire migration and backup hooks through the project release configuration. Read the [baseline spec](../docs/spec.md#baseline-for-story-0) and [stack rules](../rules/nextjs.md). Flag protected path and check script changes for the applicable review.
