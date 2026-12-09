---
name: Subqueries
group: Combining queries
works_in: MySQL, PostgreSQL
from: DataCamp Course 4
tags: [sql, sql-dictionary]
summary: A query inside another query.
---

New to this? Start with the step-by-step guide: [[How subqueries work]].

## What it does

A subquery is a `SELECT` in brackets, used inside another query. Where you put it decides what it must return:

| Where | Must return | Example |
|---|---|---|
| In `SELECT` or compared with `=` | **one value** (one row, one column) | `pts > (SELECT AVG(pts) FROM players)` |
| After `IN` | one column, any number of rows | `team IN (SELECT team FROM teams)` |
| In `FROM` | a whole table (needs an alias) | `FROM (SELECT …) AS t` |
| After `EXISTS` | anything | see [[EXISTS]] |

## How it behaves

- A **correlated** subquery uses a column of the outer row (`WHERE p2.team = p.team`). It is worked out again for each outer row.
- A one-value subquery that finds **no rows** gives NULL.
- A one-value subquery that finds **two or more rows** is an error.

## Examples

Players above the overall average (78):

<!-- run -->
```sql
SELECT name, pts FROM players
WHERE pts > (SELECT AVG(pts) FROM players)
ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |

<!-- /out -->

Players above **their own team's** average (correlated):

<!-- run -->
```sql
SELECT p.name, p.team, p.pts FROM players p
WHERE p.pts > (SELECT AVG(p2.pts) FROM players p2 WHERE p2.team = p.team)
ORDER BY p.name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts |
|---|---|---|
| Ann | Red | 90 |
| Bo | Red | 90 |

<!-- /out -->

A subquery that returns more than one row where one value is needed:

<!-- run -->
```sql
SELECT name FROM players WHERE pts = (SELECT pts FROM players WHERE team = 'Red')
```

<!-- out -->
**MySQL result:**

Error: `Subquery returns more than 1 row`

**PostgreSQL result:**

Error: `more than one row returned by a subquery used as an expression`

<!-- /out -->

## Works well with

[[CTE (WITH)]]: the same idea, but with a name and written at the top, which is much easier to read when you have more than one step.
