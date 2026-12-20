# Next.js and TypeScript

Use the [Medium engineering design](../docs/spec.md#engineering-medium), the [approved mockup](../docs/mockup.html) and [REQ-3/5/6/10/12/13](../docs/prd.md#requirements) when reviewing a screen.

## Routes, data and errors

1. Under `web/`, keep App Router page, layout, loading, error and route entry points in `app/`, reusable PascalCase components in `components/` and shared modules in `lib/`. Render on the server by default. Mark interactive controls, live subscriptions and browser verification as client boundaries.
2. Call REST endpoints through `lib/api.ts`, generated from FastAPI OpenAPI. Keep environment reads in `lib/env.ts` and build-time configuration in `next.config.ts`. Forward session-bound requests per user and disable shared caching of private responses.
3. Only `lib/live.ts` owns WebSockets, reconnect and snapshot recovery. Display server-supplied public price, minimum, revision and effective end. Keep position and maximum scoped to the signed-in bidder. Clear private state on sign-out. Use the review's lot and submission ID through confirmation and retries.
4. Show pending state, disable duplicate actions and preserve inputs. Prefer the PRD’s field or business error. On timeout after ten seconds or unknown failure show “That didn’t go through. Try again.” Show a receipt only for a confirmed server outcome. After a stale review or interrupted stream, refresh the snapshot before enabling confirmation.
5. Format USD, viewer-zone dates and countdowns in `lib/format.ts`. Put independent result recomputation in `lib/verify/`, shared with the CLI. Price and permission decisions for user actions come from the API.

## Approved design

The approved stylesheet is inline in `docs/mockup.html`. At baseline extract its design declarations into a shared stylesheet under `docs/design/` and link that stylesheet from the root layout through a build-served asset. Preserve its cascade, dark palette, media queries and font-relative URLs. Derive every screen colour, font family, type size, radius and shadow from those declarations. Where the mockup uses a literal, define that approved value once in the shared sheet. Components use shared classes and CSS variables. Serve the supplied Geist WOFF2 locally with its license and use the original SVGs in `docs/design/placeholders/` for seeded lot images.

Match the catalog's 4/3/2-column layout at 961/741/740 px and the stacked featured lot at ≤670 px. Keep desktop lot overlays scrollable, up to 970 px wide. At 390 px keep all catalog views accessible, 44 px touch targets, visible focus and unobstructed form actions. Preserve tabular price/timer digits, keyboard dismissal and return focus. Review fixtures in `docs/design/logs/` and the example publication page for live, closed, cancelled and mismatch presentation. Use production rules and independent publication for real results.

## Enforced by CI

- ESLint with Next.js core-web-vitals and TypeScript configurations, run by `npm run lint`. TypeScript `strict: true`, checked with `tsc --noEmit`. Run `npm audit --audit-level=high`.
- Regenerate the typed client from the current OpenAPI schema in `checks/types` and fail on drift.
- `bin/rules` enumerates files with `git ls-files --cached --others --exclude-standard`. In web application sources reject direct API fetches outside `lib/api.ts`, WebSocket construction outside `lib/live.ts`, money/date formatting outside `lib/format.ts`, and environment reads outside the settings modules above. Check that the root layout loads the design stylesheet and reject new screen colour, font, size-of-type, radius or shadow literals outside the shared sheet.
- Playwright in Chromium checks responsive layout, focus, retry and live confirmation states against the relevant PRD story.
