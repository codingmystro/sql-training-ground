---
name: Window frames (ROWS and RANGE)
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
aliases: [ROWS BETWEEN, RANGE BETWEEN, Running total, Moving average]
from: DataCamp Course 5, Course Path
tags: [sql, sql-dictionary]
summary: Choose exactly which rows around the current row a window function looks at.
---

New to this? Start with the step-by-step guide: [[How window functions work]].

## What it does

A frame says which rows, **relative to the current row**, the function should use. This is how you get running totals and moving averages.

## Syntax

```sql
SUM(x) OVER (
  ORDER BY d
  ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
)
```

| Piece | Means |
|---|---|
| `UNBOUNDED PRECEDING` | from the first row of the group |
| `n PRECEDING` | n rows before |
| `CURRENT ROW` | this row |
| `n FOLLOWING` | n rows after |
| `UNBOUNDED FOLLOWING` | to the last row of the group |

## How it behaves

**ROWS vs RANGE:**

- `ROWS` counts **rows**. "2 preceding" means the 2 rows above, whatever their dates.
- `RANGE` looks at **values**. `RANGE BETWEEN INTERVAL '2' DAY PRECEDING AND CURRENT ROW` means "rows whose date is within the last 2 days". Missing days are simply not there.

**The default frame.** With `ORDER BY` and no frame, the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. Two things follow:

1. That's why a plain `SUM(x) OVER (ORDER BY d)` is a running total.
2. With `RANGE`, rows that **tie** on the `ORDER BY` value are all included together. A running total over tied dates jumps by both at once.

## Examples

Running total, and a 3-row moving average, versus a true 3-**day** window:

<!-- run -->
```sql
SELECT sale_date, amount,
       SUM(amount) OVER (ORDER BY sale_date) AS running_total,
       ROUND(AVG(amount) OVER (ORDER BY sale_date ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 1) AS avg_last_3_rows,
       ROUND(AVG(amount) OVER (ORDER BY sale_date RANGE BETWEEN INTERVAL '2' DAY PRECEDING AND CURRENT ROW), 1) AS avg_last_3_days
FROM daily_sales
ORDER BY sale_date
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount | running_total | avg_last_3_rows | avg_last_3_days |
|---|---|---|---|---|
| 2024-03-01 | 100 | 100 | 100.0 | 100.0 |
| 2024-03-02 | 120 | 220 | 110.0 | 110.0 |
| 2024-03-03 | 90 | 310 | 103.3 | 103.3 |
| 2024-03-05 | 150 | 460 | 120.0 | 120.0 |
| 2024-03-06 | 130 | 590 | 123.3 | 140.0 |

<!-- /out -->

Look at 6 March. The 3-row average uses the 3 rows 3, 5 and 6 March (123.3). The 3-day average uses only 4 to 6 March, and 4 March doesn't exist, so it averages 5 and 6 March (140.0).

The tie trap. Ann and Bo both have 90 points, so the default `RANGE` frame adds them together:

<!-- run -->
```sql
SELECT name, pts,
       SUM(pts) OVER (ORDER BY pts DESC) AS default_range,
       SUM(pts) OVER (ORDER BY pts DESC, name ROWS UNBOUNDED PRECEDING) AS by_rows
FROM players WHERE pts IS NOT NULL
ORDER BY pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | default_range | by_rows |
|---|---|---|---|
| Ann | 90 | 180 | 90 |
| Bo | 90 | 180 | 180 |
| Di | 80 | 260 | 260 |
| Cy | 70 | 330 | 330 |
| Flo | 60 | 390 | 390 |

<!-- /out -->

## MySQL vs PostgreSQL

`INTERVAL '2' DAY` in a `RANGE` frame works in both. In PostgreSQL you'll also see `INTERVAL '2 days'`, which MySQL doesn't accept.

## Works well with

[[SUM]], [[AVG]], [[FIRST_VALUE and LAST_VALUE]], [[OVER and PARTITION BY]].
