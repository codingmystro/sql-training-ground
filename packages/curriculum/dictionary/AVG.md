---
name: AVG
group: Aggregate functions
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: The average of the non-NULL values.
---

## What it does

`AVG(col)` = `SUM(col) / COUNT(col)`. It skips NULLs in **both** the top and the bottom.

## NULLs and edge cases

- NULLs are left out completely, so they don't pull the average down.
- If you want missing values to count as 0, write `AVG(COALESCE(col, 0))`. See [[COALESCE]].

## MySQL vs PostgreSQL

Both give a decimal answer, but show different numbers of decimals. Use [[ROUND]] to control it.

## Examples

<!-- run -->
```sql
SELECT team, AVG(pts) AS avg_pts, ROUND(AVG(pts), 1) AS rounded
FROM players WHERE team IS NOT NULL
GROUP BY team ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | avg_pts | rounded |
|---|---|---|
| Blue | 80.0000 | 80.0 |
| Red | 83.3333 | 83.3 |

_PostgreSQL shows the same numbers with more decimal places._

<!-- /out -->

Blue's average is 80, not 40: Ed's NULL is left out.

A rate is just an average of 1s and 0s:

<!-- run -->
```sql
SELECT ROUND(AVG(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 2) AS completed_rate FROM orders
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| completed_rate |
|---|
| 0.67 |

<!-- /out -->

## Common mistake

Averaging averages. The average of two team averages is not the average of all players when the teams have different sizes.
