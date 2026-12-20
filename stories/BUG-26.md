# BUG-26: Exercise setup and confirm that it preserves other instances
Severity: medium
Category: test
Status: fixed
Requirements: REQ-12, REQ-13, REQ-14, REQ-15
Visible: no
Product: no
Files: tests/vectors/setup.test.mjs, bin/setup

## What

The checkout identity test skips setup. It cannot catch missing hooks or setup that changes another instance's data.

## Expected result

Run setup against two isolated, disposable instances. Verify that setup installs the intended hooks and that a record saved in the first instance survives setup of the second. Keep both instances separate from the existing Lotline Docker project and its database on port 54329.

## Notes

[STR-0 first review](../.pod/reports/STR-0-review-20261220T161316Z.md) identified the missing coverage in the setup test.

The [second review](../.pod/reports/STR-0-review-20261220T162438Z.md) verified the setup isolation test in STR-0. Fixed in the [production baseline](https://github.com/ajpasco/pod-test-auctions-codex/pull/2).
