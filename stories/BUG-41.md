# BUG-41: Route WebSocket upgrades to the auction handlers
Severity: medium
Category: prd
Requirements: REQ-5, REQ-12, REQ-15
Visible: no
Product: no
Files: api/pyproject.toml, api/uv.lock, api/app/routers/, api/tests/

## What

Start the API in a clean checkout and request a WebSocket upgrade on each auction WebSocket URL. The server logs missing WebSocket support and returns a generic 404 before either registered handler can respond.

## Expected result

Use the standard API setup to reach both registered handlers. While the feature is disabled, confirm the expected refusals with no database mutation or outbound delivery. Keep coverage compatible with subsequently enabling the live feature.

## Notes

[STR-1 first QA](../.pod/reports/STR-1-qa-20261220T180610Z.md)
