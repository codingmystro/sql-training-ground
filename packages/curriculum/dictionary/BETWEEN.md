---
name: BETWEEN
group: Filtering
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Checks if a value is in a range, including both ends.
---

## What it does

`x BETWEEN a AND b` means `x >= a AND x <= b`. **Both ends are included.**

## How it behaves

- Order matters: `BETWEEN 10 AND 1` matches nothing.
- With a NULL `x`, the result is unknown, so the row is dropped.

## NULLs and edge cases

**Dates with times are the trap.** `ordered_at BETWEEN '2024-02-01' AND '2024-02-29'` stops at **midnight at the start of** 29 Feb, so an order later that day is missed.

## Examples

Order 106 was placed on 29 Feb at 23:59:59, and `BETWEEN` misses it:

<!-- run -->
```sql
SELECT order_id, ordered_at FROM orders
WHERE ordered_at BETWEEN '2024-02-01' AND '2024-02-29'
ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | ordered_at |
|---|---|
| 104 | 2024-02-02 08:05:00 |
| 105 | 2024-02-14 20:45:00 |

<!-- /out -->

The safe pattern for a date range is "from the start, up to but not including the next start":

<!-- run -->
```sql
SELECT order_id, ordered_at FROM orders
WHERE ordered_at >= '2024-02-01' AND ordered_at < '2024-03-01'
ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | ordered_at |
|---|---|
| 104 | 2024-02-02 08:05:00 |
| 105 | 2024-02-14 20:45:00 |
| 106 | 2024-02-29 23:59:59 |

<!-- /out -->

## Common mistake

Using `BETWEEN` on timestamps for "the whole month". Use `>= start AND < next_start` instead.
