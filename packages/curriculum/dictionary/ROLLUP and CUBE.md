---
name: ROLLUP and CUBE
group: Aggregate functions
works_in: ROLLUP in MySQL and PostgreSQL (different syntax). CUBE and GROUPING SETS are PostgreSQL only.
aliases: [ROLLUP, CUBE, GROUPING SETS, GROUPING]
from: DataCamp Course 5, Course 9
tags: [sql, sql-dictionary]
summary: Adds subtotal and grand-total rows to a GROUP BY.
---

## What it does

- `ROLLUP (a, b)` gives groups by `(a, b)`, plus subtotals per `a`, plus a grand total.
- `CUBE (a, b)` gives every combination: by `(a, b)`, by `a`, by `b`, and the grand total.
- `GROUPING SETS ((a), (b), ())` lets you list exactly which groupings you want.

The subtotal rows show **NULL** in the columns that were "rolled up".

## Syntax

```sql
GROUP BY ROLLUP (a, b)        -- PostgreSQL
GROUP BY a, b WITH ROLLUP     -- MySQL
GROUP BY CUBE (a, b)          -- PostgreSQL only
```

## NULLs and edge cases

How do you tell a subtotal NULL from a real NULL in the data? `GROUPING(col)` is 1 on a subtotal row and 0 otherwise. Both databases have it.

## Examples

Sales per status with a grand total:

<!-- run: pg -->
```sql
SELECT status, COUNT(*) AS orders, SUM(amount) AS total
FROM orders GROUP BY ROLLUP (status) ORDER BY status
```

<!-- out -->
**PostgreSQL result:**

| status | orders | total |
|---|---|---|
| cancelled | 1 | NULL |
| completed | 4 | 110.75 |
| pending | 1 | 60.00 |
| NULL | 6 | 170.75 |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT status, COUNT(*) AS orders, SUM(amount) AS total
FROM orders GROUP BY status WITH ROLLUP
```

<!-- out -->
**MySQL result:**

| status | orders | total |
|---|---|---|
| cancelled | 1 | NULL |
| completed | 4 | 110.75 |
| pending | 1 | 60.00 |
| NULL | 6 | 170.75 |

<!-- /out -->

Label the total row with `GROUPING` and [[CASE]]:

<!-- run: pg -->
```sql
SELECT CASE WHEN GROUPING(status) = 1 THEN 'ALL' ELSE status END AS status,
       COUNT(*) AS orders
FROM orders GROUP BY ROLLUP (status) ORDER BY GROUPING(status), status
```

<!-- out -->
**PostgreSQL result:**

| status | orders |
|---|---|
| cancelled | 1 |
| completed | 4 |
| pending | 1 |
| ALL | 6 |

<!-- /out -->

## Common mistake

Using `COALESCE(status, 'ALL')` to label totals. If the data itself has NULL statuses, those get mislabelled as the total. `GROUPING()` is exact.
