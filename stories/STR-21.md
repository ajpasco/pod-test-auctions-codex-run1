# STR-21: Close auctions and create sold orders
Requirements: REQ-2, REQ-3, REQ-4, REQ-7, REQ-8, REQ-10, REQ-15
Visible: no
Product: no
Files: api/app/auctions/close.py, api/app/auctions/lifecycle.py, api/app/log/settlement.py, api/app/payments/orders.py, api/app/jobs/close.py, api/app/sample_data/close.py, api/tests/test_close.py, tests/vectors/settlement.json

## What

- Scan due lots at startup and every 250 ms independent of job backlog. Skip locked rows and recheck the effective deadline under the same lot lock.
- Record one close with the correct winner and price, or Unsold with no order. Append sold reveal evidence in canonical order without changing sealed entries.
- For a sale commit one order with its effective-close-plus-48-hour deadline and half-up 5% fee. Commit notifications and publication work with the result so downstream jobs can link the durable order.

## Out of scope

Buyer/seller screens, delivery workers and external checkout.

## Test matrix

| Case | Kind (works / fails properly / edge) | Expected |
| --- | --- | --- |
| Sold lot reaches its final end | works | Close once with correct result, reveal, matching order and durable event jobs. |
| Bid arrives at or after the end while closer is offline | fails properly | Refuse the bid and close once within one second of recovery. |
| Rolling restart and concurrent bid extension at the scheduled scan | edge | Recheck the revised end and close only once at the final deadline. A zero-bid lot creates no order. |

## Notes

Needs STR-13, STR-17 and STR-18.
