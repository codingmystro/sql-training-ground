---
name: DATE_TRUNC
group: Dates and times
works_in: PostgreSQL only. MySQL uses DATE_FORMAT or other tricks.
from: DataCamp Course 6, Course 8
tags: [sql, sql-dictionary]
summary: Round a date down to the start of its month, week, day, hour…
---

## What it does

`DATE_TRUNC('month', d)` sets everything smaller than a month back to the start. 14 Feb 20:45 → 1 Feb 00:00.

It's the cleanest way to group by month or week, because the year stays part of the value.

## Examples

Orders per month:

<!-- run: pg -->
```sql
SELECT DATE_TRUNC('month', ordered_at) AS month, COUNT(*) AS orders
FROM orders GROUP BY 1 ORDER BY 1
```

<!-- out -->
**PostgreSQL result:**

| month | orders |
|---|---|
| 2024-01-01 00:00:00 | 3 |
| 2024-02-01 00:00:00 | 3 |

<!-- /out -->

Weeks start on **Monday**. (3 March 2024 was a Sunday, so its week started on 26 February.) Truncating a plain date gives a timestamp with a time zone; add `::date` if you want a date back:

<!-- run: pg -->
```sql
SELECT DATE_TRUNC('week', DATE '2024-03-03') AS week_start
```

<!-- out -->
**PostgreSQL result:**

| week_start |
|---|
| 2024-02-26 00:00:00+00 |

<!-- /out -->

## MySQL vs PostgreSQL

MySQL has no `DATE_TRUNC`. Common replacements:

| Unit | MySQL |
|---|---|
| month | `DATE_FORMAT(d, '%Y-%m-01')` |
| day | `DATE(d)` |
| year | `MAKEDATE(YEAR(d), 1)` |

<!-- run: mysql -->
```sql
SELECT DATE_FORMAT(ordered_at, '%Y-%m-01') AS month, COUNT(*) AS orders
FROM orders GROUP BY month ORDER BY month
```

<!-- out -->
**MySQL result:**

| month | orders |
|---|---|
| 2024-01-01 | 3 |
| 2024-02-01 | 3 |

<!-- /out -->

## Works well with

[[GROUP BY]], [[GENERATE_SERIES]] (to list every month, including empty ones).

## Common mistake

Confusing it with [[TRUNC and TRUNCATE|TRUNC]], which cuts decimals off numbers.
