# Lotline proof entry points

Run against an isolated, authorized pilot fixture with synchronized clocks.
Provide the authorized origin as both `PROOF_ORIGIN` and `PROOF_TARGET_APPROVED`.
Save each command's summary, the tested SHA, environment, data size and failures
with the proof results. Keep session credentials and private fixture data local.

- `bin/seed-proof` adds 100,000 local records to `proof_listings`. Use the catalog
  story's corresponding fixture when the catalog search endpoint lands.
  Set `SEARCH_PATH` to the seeded query and run `k6 run load/search.js`.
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
