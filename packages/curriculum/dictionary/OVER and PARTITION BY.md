---
name: OVER and PARTITION BY
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
aliases: [OVER, PARTITION BY, Window functions]
from: DataCamp Course 4, Course 5
tags: [sql, sql-dictionary]
summary: How window functions work. Calculate across rows without squashing them into groups.
---

New to this? Start with the step-by-step guide: [[How window functions work]].

## What it does

`OVER (...)` turns a function into a **window function**. It calculates across a set of rows (the "window"), but unlike [[GROUP BY]], **every row stays** in the result.

## Syntax

```sql
function(...) OVER (
  PARTITION BY group_col     -- optional: restart for each group
  ORDER BY sort_col          -- optional: order inside each group
  ROWS BETWEEN … AND …       -- optional: the frame, see Window frames
)
```

## How it behaves

| | GROUP BY | Window function |
|---|---|---|
| Rows in the result | one per group | **all of them** |
| Can show the row's own columns too | no | yes |

- `PARTITION BY` splits rows into groups. The function starts over in each one. Without it, all rows are one group.
- `ORDER BY` inside `OVER` sets the order for numbering, running totals, previous/next row, and so on. It does **not** sort the final result. Use a normal [[ORDER BY]] at the end for that.
- Window functions run near the end (see [[How SQL runs a query]]), so you can't use them in `WHERE`. Wrap in a [[CTE (WITH)|CTE]] first.

## Examples

Each player next to their team's total and average, with every row kept:

<!-- run -->
```sql
SELECT name, team, pts,
       SUM(pts) OVER (PARTITION BY team) AS team_total,
       ROUND(100.0 * pts / SUM(pts) OVER (PARTITION BY team), 1) AS pct_of_team
FROM players
WHERE team IS NOT NULL
ORDER BY team, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts | team_total | pct_of_team |
|---|---|---|---|---|
| Di | Blue | 80 | 80 | 100.0 |
| Ed | Blue | NULL | 80 | NULL |
| Ann | Red | 90 | 250 | 36.0 |
| Bo | Red | 90 | 250 | 36.0 |
| Cy | Red | 70 | 250 | 28.0 |

<!-- /out -->

## Works well with

[[ROW_NUMBER]], [[RANK and DENSE_RANK]], [[LAG and LEAD]], [[NTILE]], [[FIRST_VALUE and LAST_VALUE]], [[Window frames (ROWS and RANGE)]].
