# BUG-34: Enforce the shared font rules in CSS shorthand
Severity: medium
Category: test
Requirements: REQ-15
Visible: no
Product: no
Files: bin/stack_rules.py, tests/vectors/

## What

The stack rule check can miss literal font sizes and families declared together using the CSS font shorthand.

## Expected result

Check both shorthand and longhand declarations. Confirm examples with disallowed size and family literals fail and examples using the approved shared styles pass.

## Notes

[STR-0 sixth review](../.pod/reports/STR-0-review-20261220T170445Z.md)

The [second QA run](../.pod/reports/STR-0-qa-20261220T170749Z.md) reproduced this defect.
