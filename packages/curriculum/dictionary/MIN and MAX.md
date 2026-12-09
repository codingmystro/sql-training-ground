---
name: MIN and MAX
group: Aggregate functions
works_in: MySQL, PostgreSQL
aliases: [MIN, MAX]
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: The smallest and largest value. Works on numbers, text and dates.
---

## What it does

`MIN(col)` gives the smallest value, `MAX(col)` the largest. NULLs are skipped.

## How it behaves

- Numbers: smallest / largest.
- Dates: earliest / latest.
- Text: first / last in alphabetical order.

## Examples

<!-- run -->
```sql
SELECT MIN(pts) AS lowest, MAX(pts) AS highest, MIN(joined_on) AS first_join, MAX(name) AS last_name_alphabetically
FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| lowest | highest | first_join | last_name_alphabetically |
|---|---|---|---|
| 60 | 90 | 2024-01-15 | Flo |

<!-- /out -->

## Common mistake

Trying to get the **row** that has the max with `SELECT name, MAX(pts)`. That fails (or, with old settings, gives a random name).
Use a subquery (`WHERE pts = (SELECT MAX(pts) …)`) or [[ROW_NUMBER]] / [[RANK and DENSE_RANK]].

<!-- run -->
```sql
SELECT name, pts FROM players WHERE pts = (SELECT MAX(pts) FROM players) ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |

<!-- /out -->

## Works well with

[[GREATEST and LEAST]] compare values **across columns** in one row. MIN and MAX compare **down** a column.
