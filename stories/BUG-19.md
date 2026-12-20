# BUG-19: Account for the supplied validation, password and image tools
Severity: medium
Category: prd
Status: fixed
Requirements: REQ-1, REQ-2, REQ-4, REQ-7, REQ-10
Visible: no
Product: no
Files: docs/spec.md

## What

The tier comparison omits details of Pydantic, pwdlib with Argon2 and Pillow with HEIC support. The relationship between the Complex broker and Procrastinate is unclear.

## Expected result

Account for the tools named in the supplied stack for both tiers. Explain which tasks use Procrastinate and which use the broker in Complex.

## Notes

[Architecture recheck](../.pod/reports/product-spec-check-20261220T152043Z.md)

The [independent review](../.pod/reports/product-spec-check-20261220T152452Z.md) confirmed the tools and their responsibilities in d6dc7fa.
