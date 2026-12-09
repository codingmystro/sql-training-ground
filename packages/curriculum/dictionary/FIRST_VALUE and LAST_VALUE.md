---
name: FIRST_VALUE and LAST_VALUE
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
aliases: [FIRST_VALUE, LAST_VALUE, NTH_VALUE]
from: DataCamp Course 5
tags: [sql, sql-dictionary]
summary: The first or last value in the window. LAST_VALUE needs a frame to work as expected.
---

## What it does

- `FIRST_VALUE(col)` gives `col` from the **first** row of the window.
- `LAST_VALUE(col)` gives it from the **last** row of the window.

## NULLs and edge cases

**`LAST_VALUE` has a famous trap.** When `OVER` has an `ORDER BY`, the default window only reaches **up to the current row** (see [[Window frames (ROWS and RANGE)]]). So the "last" row is just the current row.

Fix: add `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.

## Examples

<!-- run -->
```sql
SELECT sale_date, amount,
       FIRST_VALUE(amount) OVER (ORDER BY sale_date) AS first_amount,
       LAST_VALUE(amount)  OVER (ORDER BY sale_date) AS last_wrong,
       LAST_VALUE(amount)  OVER (ORDER BY sale_date
                                 ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_right
FROM daily_sales
ORDER BY sale_date
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount | first_amount | last_wrong | last_right |
|---|---|---|---|---|
| 2024-03-01 | 100 | 100 | 100 | 130 |
| 2024-03-02 | 120 | 100 | 120 | 130 |
| 2024-03-03 | 90 | 100 | 90 | 130 |
| 2024-03-05 | 150 | 100 | 150 | 130 |
| 2024-03-06 | 130 | 100 | 130 | 130 |

<!-- /out -->

## Works well with

A simpler way to get the last value: `FIRST_VALUE(amount) OVER (ORDER BY sale_date DESC)`. It doesn't need a frame.
