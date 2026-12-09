---
name: GENERATE_SERIES
group: Numbers and math
works_in: PostgreSQL only. MySQL uses a recursive CTE.
from: DataCamp Course 8, Course Path
tags: [sql, sql-dictionary]
summary: Makes a list of numbers or dates, one per row.
---

## What it does

`GENERATE_SERIES(start, stop, step)` returns one row per value from `start` to `stop`. It works with numbers and with dates/timestamps.

## Examples

<!-- run: pg -->
```sql
SELECT n FROM GENERATE_SERIES(1, 10, 3) AS n
```

<!-- out -->
**PostgreSQL result:**

| n |
|---|
| 1 |
| 4 |
| 7 |
| 10 |

<!-- /out -->

Every day from 1 to 6 March, with sales or 0. 4 March now shows up:

<!-- run: pg -->
```sql
SELECT d::date AS sale_date, COALESCE(s.amount, 0) AS amount
FROM GENERATE_SERIES(DATE '2024-03-01', DATE '2024-03-06', INTERVAL '1 day') AS d
LEFT JOIN daily_sales s ON s.sale_date = d::date
ORDER BY d
```

<!-- out -->
**PostgreSQL result:**

| sale_date | amount |
|---|---|
| 2024-03-01 | 100 |
| 2024-03-02 | 120 |
| 2024-03-03 | 90 |
| 2024-03-04 | 0 |
| 2024-03-05 | 150 |
| 2024-03-06 | 130 |

<!-- /out -->

`GENERATE_SERIES` with dates gives **timestamps**, so `::date` turns them back into dates.

## MySQL vs PostgreSQL

MySQL doesn't have it. Use a [[Recursive CTE]], which has a full "fill the missing days" example that runs in both.

## Works well with

[[LEFT JOIN]] + [[COALESCE]] to fill gaps in a time series.
