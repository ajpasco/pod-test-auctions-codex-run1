# BUG-10: Clarify account restrictions and auction messages
Severity: low
Category: visual
Status: open
Requirements: REQ-1, REQ-4, REQ-5, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11
Visible: yes
Product: yes
Files: docs/mockup.html

## What

Unconfirmed and suspended views offer Sell while selling is unavailable. The ended notice omits the lot name. Reconnecting shows both bid steps at once. Settings emphasizes checkmarks and the pending result lacks a visible route to its log.

[Open the affected preview](../docs/mockup.html#confirm-email).

## Expected result

Make restrictions clear, name the lot, and show which step is waiting. Balance email labels and controls. Let readers inspect the log while the outside copy is pending.

## Notes

[Review and evidence](../.pod/reports/product-design-check-20261220T061032Z.md). Check at 390 and 1280 pixels.

Keep the receipt label with its code. Identify the order on checkout cancellation and decline, and retain the rated person’s name on a rating error. Include the Sell link on the unconfirmed seller screen. [Latest visual review](../.pod/reports/product-design-check-20261220T150425Z.md).
