---
name: COUNT
group: Aggregate functions
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Counts rows or non-NULL values.
---

## What it does

There are three kinds, and they give different answers:

| Form | Counts |
|---|---|
| `COUNT(*)` | **rows**, whatever is in them |
| `COUNT(col)` | rows where `col` is **not NULL** |
| `COUNT(DISTINCT col)` | **different** non-NULL values of `col` |

## NULLs and edge cases

- `COUNT` never returns NULL. With no rows, it returns **0**. (Every other aggregate returns NULL there.)
- After a [[LEFT JOIN]], count a column from the right table, not `*`, or rows with no match are counted as 1.

## Examples

<!-- run -->
```sql
SELECT COUNT(*) AS all_rows, COUNT(pts) AS with_points, COUNT(DISTINCT pts) AS different_points, COUNT(team) AS with_team
FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| all_rows | with_points | different_points | with_team |
|---|---|---|---|
| 6 | 5 | 4 | 5 |

<!-- /out -->

No rows at all: COUNT says 0, SUM says NULL:

<!-- run -->
```sql
SELECT COUNT(*) AS n, SUM(pts) AS total FROM players WHERE team = 'Green'
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| n | total |
|---|---|
| 0 | NULL |

<!-- /out -->

## Works well with

[[GROUP BY]] for counts per group, [[HAVING]] to filter on the count, [[CASE]] or [[FILTER]] to count only some rows.

## Common mistake

`COUNT(*)` after a LEFT JOIN. See [[LEFT JOIN]]: Green would be counted as having 1 player.
