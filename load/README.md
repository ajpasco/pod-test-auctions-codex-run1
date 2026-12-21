# Lotline proof entry points

Run against an isolated, authorized pilot fixture with synchronized clocks.
Provide the authorized origin as both `PROOF_ORIGIN` and `PROOF_TARGET_APPROVED`.
Save each command's summary, the tested SHA, environment, data size and failures
with the proof results. Keep session credentials and private fixture data local.

- For the local Browse workload, use the disposable setup below.
- Set `PAGE_PATH` and run `k6 run load/page.js` with k6 browser Chromium.
  It measures browser LCP across 50 navigations and fails on unsuccessful loads.
- Run `k6 run load/close.js` with `LOT_SOCKET_PATH`, `LOT_BID_PATH` and a
  local `PROOF_BIDS_FILE` referencing a JSON array of at least 1,000 reviewed
  submissions. Each contains `body`, `cookie`, `csrf` and `expectedStatus`.
  Use distinct reviewed submission IDs, enough invited bidders to stay within
  account limits, and one closing lot. The socket adapter consumes `revision`
  frames with `committed_at`. Wire these inputs to the real endpoints and frame
  contract when those stories land. Preserve accepted receipt IDs for the
  database comparison. Pair this transport proof with browser tests measuring
  commit to visible public and private state, duplicate outcomes and persistence.
- During restart and rollback drills, run
  `bin/operational-proof WEB_ORIGIN API_ORIGIN 600` alongside continuous public
  reads and bid checks. Keep the first and last confirmed bid and receipt
  sequence, the restart or rollback timestamps, and the final database
  comparison. Record email handoff failures and reconciliation evidence when
  delivery exists.

See the [operator runbooks](../docs/runbooks) and the published proof matrix in
the [PRD](../docs/prd.md).

## Local Browse proof

Run from a disposable checkout with the pinned dependencies installed
(`bin/setup --dependencies-only`). Resetting the test database erases that
checkout's test data. Use the same `POD_PORT` and `POD_DATABASE`, if set, for
every command.

```sh
export APP_ENV=test
bin/db test reset
export DATABASE_URL="$(bin/db test url)"
bin/toolchain uv run --directory api --locked alembic upgrade head
bin/seed-proof
proof_api_port=$((${POD_PORT:-3000} + 5))
bin/toolchain uv run --directory api --locked python -m app.serve --port "$proof_api_port"
```

The seed requires `APP_ENV=test` and adds 100,000 synthetic live listing and
auction pairs to the catalog.
Rerunning it in the same database preserves the 100,000 pairs, their IDs and their
deadlines. For a fresh proof after the deadlines pass, reset and
reseed the disposable database. Run `bin/seed --feature catalog` as well if you
want the normal examples in the same catalog.

With only the proof seed, check `GET /listings` and `GET /listings?page=2` for
24 distinct cards each in deadline and auction ID order. Page 4167 has 16
cards and `has_more: false`, and page 4168 is empty.

Run the local timing proof from a second terminal in the same checkout. If you
set a custom `POD_PORT` for the API, set it to the same value here.

```sh
proof_api_port=$((${POD_PORT:-3000} + 5))
export PROOF_ORIGIN="http://127.0.0.1:$proof_api_port"
export PROOF_TARGET_APPROVED="$PROOF_ORIGIN"
export SEARCH_PATH='/listings'
k6 run load/search.js
```

This measures the default Browse query. Set `SEARCH_PATH` to a specific page
such as `/listings?page=4167` to time that page. The text search proof can use
the same fixture when the search endpoint lands.
