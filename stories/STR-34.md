# STR-34: Rate the other party after payment
Requirements: REQ-8, REQ-9, REQ-12, REQ-13, REQ-14
Visible: yes
Product: yes
Files: web/app/(account)/orders/, web/app/(public)/profiles/, web/components/orders/, web/components/profiles/, api/app/routers/ratings.py, api/app/accounts/ratings.py, api/app/accounts/profiles.py, api/app/sample_data/ratings.py, api/tests/test_ratings.py, web/e2e/ratings.spec.ts

## What

- After payment, buyer and seller each rate the other once. Show the correct named person and order throughout confirmation and errors.
- Require an integer from 1 to 5 and allow an optional plain-text comment up to 500 characters with the PRD messages.
- Publish the visible average, count and latest 20 visible comments, or No ratings yet. Keep submitted ratings immutable for users.

[Mockup](../docs/mockup.html#rate-seller) · [rate buyer](../docs/mockup.html#rate-buyer) · [rating error](../docs/mockup.html#rating-error) · [rating saved](../docs/mockup.html#rating-saved) · [seller rating saved](../docs/mockup.html#seller-rating-saved) · [public profile](../docs/mockup.html#public-profile)

## Out of scope

Admin removal and rating editing.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Paid buyer and seller each submit a rating | works | The ratings appear on the counterpart profiles with the correct aggregates. |
| Unpaid order, unrelated account, invalid stars or overlong comment | fails properly | Refuse and retain the applicable inputs beside the named rated person. |
| Two submissions from one rater and more than 20 comments | edge | Only one rating per order/rater is stored, and the profile shows 20 visible comments with all visible ratings counted. |

## Notes

Needs STR-29, STR-30 and STR-33.

Cover buyer-specific copy and the error context from [BUG-11](BUG-11.md) and [BUG-10](BUG-10.md).
