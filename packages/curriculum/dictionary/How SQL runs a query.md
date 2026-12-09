---
name: How SQL runs a query
group: Start here
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: The order the database really follows, which is not the order you write it in.
---

## What it does

You **write** a query in this order: `SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY … LIMIT`.
The database **runs** it in a different order. Knowing that order explains most "why doesn't this work?" moments.

## How it behaves

| Step | Clause | What happens |
|---|---|---|
| 1 | `FROM` / `JOIN` | Pick the tables and glue them together |
| 2 | `WHERE` | Throw away rows you don't want (one row at a time) |
| 3 | `GROUP BY` | Put the remaining rows into groups |
| 4 | `HAVING` | Throw away **groups** you don't want |
| 5 | `SELECT` | Work out the columns, aggregates and window functions |
| 6 | `DISTINCT` | Remove duplicate result rows |
| 7 | `ORDER BY` | Sort |
| 8 | `LIMIT` / `OFFSET` | Keep only some rows |

## What this explains

- **You can't use a column alias in `WHERE`.** The alias is made in step 5, but `WHERE` runs in step 2.
- **You can't use `COUNT()` or `SUM()` in `WHERE`.** Groups don't exist yet in step 2. Use [[HAVING]].
- **You can't use a window function in `WHERE`.** It's calculated in step 5. Wrap the query in a [[Subqueries|subquery]] or a [[CTE (WITH)|CTE]] and filter outside.
- **You *can* use an alias in `ORDER BY`.** Step 7 comes after step 5.

## MySQL vs PostgreSQL

- MySQL also lets you use a `SELECT` alias in `GROUP BY` and `HAVING`. PostgreSQL allows it in `GROUP BY` but not in `HAVING`.
  Writing the full expression again works in both, so that's the safe habit.

## Examples

This fails in both databases, because `total` doesn't exist yet when `WHERE` runs:

<!-- run -->
```sql
SELECT customer, amount * 2 AS total FROM orders WHERE total > 60
```

<!-- out -->
**MySQL result:**

Error: `Unknown column 'total' in 'where clause'`

**PostgreSQL result:**

Error: `column "total" does not exist`

<!-- /out -->

Repeat the expression instead:

<!-- run -->
```sql
SELECT customer, amount * 2 AS total FROM orders WHERE amount * 2 > 60 ORDER BY total
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | total |
|---|---|
| Di | 66.00 |
| Ann | 80.00 |
| Bo | 120.00 |

<!-- /out -->
