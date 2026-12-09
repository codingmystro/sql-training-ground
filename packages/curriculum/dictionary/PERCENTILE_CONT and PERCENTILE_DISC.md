---
name: PERCENTILE_CONT and PERCENTILE_DISC
group: Aggregate functions
works_in: PostgreSQL only. MySQL has no median function.
aliases: [PERCENTILE_CONT, PERCENTILE_DISC, MEDIAN]
from: DataCamp Course 8, Course Path
tags: [sql, sql-dictionary]
summary: Median and other percentiles.
---

## What it does

- `PERCENTILE_CONT(0.5)` gives the **median**. If it falls between two values, it gives the point halfway between them.
- `PERCENTILE_DISC(0.5)` always gives a **real value from the data** (the first one at or past the 50% mark).

## Syntax

```sql
PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY col)
```

## Examples

Points are 60, 70, 80, 90, 90 (Ed's NULL is skipped):

<!-- run: pg -->
```sql
SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY pts) AS median_cont,
       PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY pts) AS median_disc,
       PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY pts) AS p25
FROM players
```

<!-- out -->
**PostgreSQL result:**

| median_cont | median_disc | p25 |
|---|---|---|
| 80 | 80 | 70 |

<!-- /out -->

With an odd number of values (like the 5 above) both give a real middle value. With an even number they differ. Leave out the 60.00 order to get 12.25, 25.50, 33.00, 40.00:

<!-- run: pg -->
```sql
SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount) AS median_cont,
       PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY amount) AS median_disc
FROM orders WHERE amount < 60
```

<!-- out -->
**PostgreSQL result:**

| median_cont | median_disc |
|---|---|
| 29.25 | 25.50 |

<!-- /out -->

## MySQL vs PostgreSQL

MySQL has neither. A median in MySQL is built with [[ROW_NUMBER]] and `COUNT(*) OVER ()`: number the rows, then average the middle one (odd count) or two (even count).

<!-- run -->
```sql
WITH ordered AS (
  SELECT amount,
         ROW_NUMBER() OVER (ORDER BY amount) AS rn,
         COUNT(*) OVER () AS n
  FROM orders WHERE amount < 60
)
SELECT AVG(amount) AS median
FROM ordered
WHERE rn IN (FLOOR((n + 1) / 2.0), CEIL((n + 1) / 2.0))
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| median |
|---|
| 29.250000 |

_PostgreSQL shows the same numbers with more decimal places._

<!-- /out -->

Note the `2.0`. With a plain `2`, PostgreSQL does whole-number division (`5 / 2 = 2`), picks only one middle row, and gets the median wrong. See [[Division]].
