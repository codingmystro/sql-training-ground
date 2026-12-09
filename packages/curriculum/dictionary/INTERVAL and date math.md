---
name: INTERVAL and date math
group: Dates and times
works_in: MySQL, PostgreSQL (different spellings)
aliases: [INTERVAL, DATE_ADD, DATE_SUB, ADDDATE]
from: DataCamp Course 6, Course Path
tags: [sql, sql-dictionary]
summary: Add or subtract days, months and hours from a date.
---

## What it does

An `INTERVAL` is an amount of time ("3 days", "1 month"). You add it to, or subtract it from, a date or timestamp.

## Syntax

| | MySQL | PostgreSQL |
|---|---|---|
| Works in both | `d + INTERVAL '3' DAY` | `d + INTERVAL '3' DAY` |
| Own style | `d + INTERVAL 3 DAY`, `DATE_ADD(d, INTERVAL 3 DAY)` | `d + INTERVAL '3 days'` |

## How it behaves

Adding a month keeps the day number, unless that day doesn't exist; then it goes to the **last day of the month**.

<!-- run -->
```sql
SELECT DATE '2024-01-31' + INTERVAL '1' MONTH AS jan31_plus_month,
       DATE '2024-02-29' + INTERVAL '1' YEAR AS leap_plus_year
```

<!-- out -->
**MySQL result:**

| jan31_plus_month | leap_plus_year |
|---|---|
| 2024-02-29 | 2025-02-28 |

**PostgreSQL result:**

| jan31_plus_month | leap_plus_year |
|---|---|
| 2024-02-29 00:00:00 | 2025-02-28 00:00:00 |

<!-- /out -->

## MySQL vs PostgreSQL

- **Type of the answer:** in PostgreSQL, `date + INTERVAL` gives a **timestamp** (with `00:00:00`). MySQL keeps it a date. `date + 3` (a plain number) adds 3 days in PostgreSQL, but in MySQL `DATE '2024-03-01' + 3` gives the number `20240304`. Always use `INTERVAL`.

<!-- run -->
```sql
SELECT DATE '2024-03-01' + INTERVAL '1' DAY AS next_day
```

<!-- out -->
**MySQL result:**

| next_day |
|---|
| 2024-03-02 |

**PostgreSQL result:**

| next_day |
|---|
| 2024-03-02 00:00:00 |

<!-- /out -->

- **Date minus date:** PostgreSQL gives a number of days. MySQL doesn't do that properly; use `DATEDIFF`. See [[Date differences]].

## Examples

Orders in the 7 days up to and including 21 January:

<!-- run -->
```sql
SELECT order_id, ordered_at FROM orders
WHERE ordered_at >= TIMESTAMP '2024-01-22 00:00:00' - INTERVAL '7' DAY
  AND ordered_at <  TIMESTAMP '2024-01-22 00:00:00'
ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | ordered_at |
|---|---|
| 102 | 2024-01-20 18:30:00 |
| 103 | 2024-01-21 11:00:00 |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT DATE_ADD(DATE '2024-03-01', INTERVAL 2 WEEK) AS two_weeks_later, DATE_SUB(DATE '2024-03-01', INTERVAL 1 DAY) AS day_before
```

<!-- out -->
**MySQL result:**

| two_weeks_later | day_before |
|---|---|
| 2024-03-15 | 2024-02-29 |

<!-- /out -->

## Works well with

[[BETWEEN]] (and why `>= … AND < …` is safer), [[Recursive CTE]] to build lists of dates.
