---
name: NTILE
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
from: DataCamp Course 5
tags: [sql, sql-dictionary]
summary: Splits the rows into N groups of (nearly) equal size, numbered 1 to N.
---

## What it does

`NTILE(4) OVER (ORDER BY x)` deals the rows into 4 buckets in order. Bucket 1 gets the first quarter, and so on.

## How it behaves

- If the rows don't split evenly, the **first** buckets get one extra row.
- It splits by **row count**, not by value. Two rows with the same value can land in different buckets.

## Examples

5 players with points into 2 buckets: the first bucket gets 3, the second gets 2.

<!-- run -->
```sql
SELECT name, pts, NTILE(2) OVER (ORDER BY pts DESC, name) AS half
FROM players WHERE pts IS NOT NULL
ORDER BY pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | half |
|---|---|---|
| Ann | 90 | 1 |
| Bo | 90 | 1 |
| Di | 80 | 1 |
| Cy | 70 | 2 |
| Flo | 60 | 2 |

<!-- /out -->

## Common mistake

Using NTILE for "top 25% by value". If many rows share a value, NTILE cuts through the middle of them. Use [[PERCENTILE_CONT and PERCENTILE_DISC]] or a [[RANK and DENSE_RANK|RANK]]-based rule instead.
