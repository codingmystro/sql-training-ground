---
name: CTE (WITH)
group: Combining queries
works_in: MySQL 8.0+, PostgreSQL
aliases: [WITH, Common table expression]
from: DataCamp Course 4
tags: [sql, sql-dictionary]
summary: Give a subquery a name at the top of the query, then use it like a table.
---

New to this? Start with the step-by-step guide: [[How CTEs work]].

## What it does

A CTE (common table expression) is a named, temporary result that only lives during one query. It lets you write a query **in steps**, top to bottom.

## Syntax

```sql
WITH step1 AS (
  SELECT …
),
step2 AS (
  SELECT … FROM step1 …
)
SELECT … FROM step2
```

## How it behaves

- Each CTE can use the ones written above it.
- You can use the same CTE several times in the main query.
- It exists only for that one query.

## MySQL vs PostgreSQL

Works the same in both (MySQL needs 8.0 or newer).

## Examples

Step 1: total spent per customer (completed orders only). Step 2: keep the big spenders:

<!-- run -->
```sql
WITH spent AS (
  SELECT customer, SUM(amount) AS total
  FROM orders
  WHERE status = 'completed'
  GROUP BY customer
)
SELECT customer, total
FROM spent
WHERE total > 30
ORDER BY total DESC
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | total |
|---|---|
| Ann | 65.50 |
| Di | 33.00 |

<!-- /out -->

Filtering on a window function needs a step like this, because `WHERE` can't see it (see [[How SQL runs a query]]):

<!-- run -->
```sql
WITH ranked AS (
  SELECT team, name, pts,
         ROW_NUMBER() OVER (PARTITION BY team ORDER BY pts DESC, name) AS rn
  FROM players
  WHERE team IS NOT NULL AND pts IS NOT NULL
)
SELECT team, name, pts FROM ranked WHERE rn = 1 ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | name | pts |
|---|---|---|
| Blue | Di | 80 |
| Red | Ann | 90 |

<!-- /out -->

## Works well with

[[Recursive CTE]], [[ROW_NUMBER]], and avoiding fan-out: aggregate in a CTE first, then join (see [[INNER JOIN]]).

## Common mistake

Putting a comma after the last CTE, before the main `SELECT`. CTEs are separated by commas; the main query is not.
