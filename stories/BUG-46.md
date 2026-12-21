# BUG-46: Explain how to get a live sign-in example after expiration
Severity: medium
Status: fixed
Category: prd
Requirements: REQ-1, REQ-15
Visible: no
Product: no
Files: README.md

## What

The example Hasselblad lot expires three days after seeding, and the existing seed command preserves the expired deadline. Users following the sign-in demo cannot find the lot on Browse.

## Expected result

Provide and verify instructions for obtaining a new isolated example with a live deadline while keeping prior records intact.

## Notes

[STR-2-review report](../.pod/reports/STR-2-review-20261220T183236Z.md)

The [fifth STR-2 review](../.pod/reports/STR-2-review-20261220T191635Z.md) verified the repair. Fixed in [STR-2](https://github.com/ajpasco/pod-test-auctions-codex/pull/6).
