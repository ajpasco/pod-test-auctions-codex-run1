# STR-37: Remove an abusive rating as an admin
Requirements: REQ-9, REQ-11, REQ-12, REQ-14
Visible: yes
Product: yes
Files: web/app/admin/ratings/, web/components/admin/RemoveRating.tsx, api/app/routers/admin_ratings.py, api/app/accounts/rating_moderation.py, api/app/sample_data/admin_ratings.py, api/tests/test_admin_ratings.py, web/e2e/admin-rating.spec.ts

## What

- Allow an admin to inspect the order, stars, author, rated account and full comment before confirming removal.
- Remove the rating from public availability and recalculate displayed comments and aggregates.
- Append the actor, target and outcome to the audit record.

[Mockup](../docs/mockup.html#admin-rating) · [public profile](../docs/mockup.html#public-profile)

## Out of scope

User removal or editing of ratings.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Admin reviews then removes a rating | works | The public profile updates and the audit records the moderation. |
| Unprivileged account requests private moderation context or tries removal | fails properly | Refuse without disclosing order details or changing ratings. |
| Duplicate moderation confirmation | edge | The rating is removed once and public totals remain consistent. |

## Notes

Needs STR-4 and STR-34.
