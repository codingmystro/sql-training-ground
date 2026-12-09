---
name: How window functions work
group: How it works
works_in: MySQL 8.0+, PostgreSQL
aliases: [Window functions, Window function, OVER clause, Analytic functions]
from: DataCamp Course 4, Course 5
tags: [sql, sql-dictionary]
summary: The big picture of window functions, step by step. Read this before the single window function entries.
---

## The idea in one sentence

A window function calculates something **across a group of related rows**, but, unlike [[GROUP BY]], it **keeps every row** and just adds the answer as a new column.

## GROUP BY vs a window function

Same question, "what is each team's total?", asked both ways:

<!-- run -->
```sql
SELECT team, SUM(pts) AS team_total
FROM players
WHERE team IS NOT NULL
GROUP BY team
ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | team_total |
|---|---|
| Blue | 80 |
| Red | 250 |

<!-- /out -->

<!-- run -->
```sql
SELECT name, team, pts, SUM(pts) OVER (PARTITION BY team) AS team_total
FROM players
WHERE team IS NOT NULL
ORDER BY team, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts | team_total |
|---|---|---|---|
| Di | Blue | 80 | 80 |
| Ed | Blue | NULL | 80 |
| Ann | Red | 90 | 250 |
| Bo | Red | 90 | 250 |
| Cy | Red | 70 | 250 |

<!-- /out -->

`GROUP BY` squashed 5 players into 2 rows. The window function kept all 5 players and wrote the team total next to each one. That's the whole trick: **you get the detail and the summary in the same row.**

## How SQL works out one window, step by step

For **every row**, SQL builds that row's "window" in four steps:

| Step | Part of `OVER (...)` | What it does | If you leave it out |
|---|---|---|---|
| 1 | `PARTITION BY team` | Keep only rows in the **same group** as this row | All rows are one group |
| 2 | `ORDER BY pts DESC` | **Line up** those rows in an order | No order (fine for totals, not for ranking or "previous row") |
| 3 | `ROWS BETWEEN … AND …` | Pick **which of the lined-up rows** count, relative to this row (the "frame") | See the default frame rule below |
| 4 | the function, e.g. `SUM(pts)` | Calculate over the rows that are left, and write the answer on this row | — |

```sql
SUM(pts) OVER (
  PARTITION BY team                                  -- 1. which group
  ORDER BY pts DESC                                  -- 2. in what order
  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW   -- 3. which rows of it
)                                                    -- 4. SUM them
```

## The default frame rule (step 3)

Most people never write a frame, so it's important to know what you get without one:

| You wrote | The window is |
|---|---|
| `OVER ()` | every row |
| `OVER (PARTITION BY team)` | every row of the team |
| `OVER (PARTITION BY team ORDER BY pts)` | from the **first row of the team up to this row**, plus any rows that **tie** with it |

That last line is why adding `ORDER BY` turns a total into a **running** total. Details in [[Window frames (ROWS and RANGE)]].

## All four steps in one query

<!-- run -->
```sql
SELECT team, name, pts,
       ROW_NUMBER() OVER (PARTITION BY team ORDER BY pts DESC, name)        AS place,
       SUM(pts)     OVER (PARTITION BY team)                                AS team_total,
       SUM(pts)     OVER (PARTITION BY team ORDER BY pts DESC, name
                          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total,
       LAG(name)    OVER (PARTITION BY team ORDER BY pts DESC, name)        AS player_above
FROM players
WHERE team IS NOT NULL AND pts IS NOT NULL
ORDER BY team, place
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | name | pts | place | team_total | running_total | player_above |
|---|---|---|---|---|---|---|
| Blue | Di | 80 | 1 | 80 | 80 | NULL |
| Red | Ann | 90 | 1 | 250 | 90 | NULL |
| Red | Bo | 90 | 2 | 250 | 180 | Ann |
| Red | Cy | 70 | 3 | 250 | 250 | Bo |

<!-- /out -->

Read the Red rows from top to bottom: Ann is 1st, the team total is 250 on every row, the running total grows 90 → 180 → 250, and each player sees the name of the player above them.

## The three families

| Family | Functions | Uses `ORDER BY`? | Uses the frame? |
|---|---|---|---|
| **Ranking** | [[ROW_NUMBER]], [[RANK and DENSE_RANK]], [[NTILE]] | yes, required | no |
| **Look at another row** | [[LAG and LEAD]], [[FIRST_VALUE and LAST_VALUE]] | yes, required | LAG/LEAD no, FIRST/LAST_VALUE **yes** |
| **Aggregates** | `SUM`, `AVG`, `COUNT`, `MIN`, `MAX` with `OVER` | optional | **yes** |

## When window functions run

They are calculated **after** `WHERE`, `GROUP BY` and `HAVING`, and **before** the final `ORDER BY` and `LIMIT` (see [[How SQL runs a query]]). Two things follow.

**1. You can't filter on them in `WHERE`.** Calculate them in a [[CTE (WITH)|CTE]] first, then filter. The best player of each team:

<!-- run -->
```sql
WITH ranked AS (
  SELECT team, name, pts,
         RANK() OVER (PARTITION BY team ORDER BY pts DESC) AS rnk
  FROM players
  WHERE team IS NOT NULL AND pts IS NOT NULL
)
SELECT team, name, pts FROM ranked WHERE rnk = 1 ORDER BY team, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | name | pts |
|---|---|---|
| Blue | Di | 80 |
| Red | Ann | 90 |
| Red | Bo | 90 |

<!-- /out -->

Ann and Bo tie for Red, so `RANK` keeps both. Use [[ROW_NUMBER]] if you want exactly one.

**2. They can use the result of `GROUP BY`.** Each status's share of all orders. `COUNT(*)` is per group, and `SUM(COUNT(*)) OVER ()` adds the groups up:

<!-- run -->
```sql
SELECT status, COUNT(*) AS orders,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct_of_all
FROM orders
GROUP BY status
ORDER BY status
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| status | orders | pct_of_all |
|---|---|---|
| cancelled | 1 | 16.7 |
| completed | 4 | 66.7 |
| pending | 1 | 16.7 |

<!-- /out -->

## Writing the same window once

If several columns share a window, name it once with `WINDOW`. It works in both databases:

<!-- run -->
```sql
SELECT name, pts,
       RANK()       OVER w AS rnk,
       DENSE_RANK() OVER w AS dense_rnk
FROM players
WHERE pts IS NOT NULL
WINDOW w AS (ORDER BY pts DESC)
ORDER BY pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | rnk | dense_rnk |
|---|---|---|---|
| Ann | 90 | 1 | 1 |
| Bo | 90 | 1 | 1 |
| Di | 80 | 3 | 2 |
| Cy | 70 | 4 | 3 |
| Flo | 60 | 5 | 4 |

<!-- /out -->

## MySQL vs PostgreSQL

- MySQL only has window functions since **8.0**.
- NULLs sort first in `DESC` in PostgreSQL and last in MySQL, which changes rankings. See [[ORDER BY]].
- PostgreSQL also has a third frame type, `GROUPS`, which counts groups of tied rows. MySQL doesn't have it.
- MySQL won't let you name a column `rank` or `row_number` without quotes (reserved words).

## Common mistakes

- **Expecting `ORDER BY` inside `OVER` to sort the result.** It only orders rows *inside the window*. Add a normal `ORDER BY` at the end.
- **Adding `ORDER BY` to a total by accident.** `SUM(x) OVER (PARTITION BY team ORDER BY d)` is a running total, not the team total.
- **Filtering in `WHERE`.** Use a CTE, as above.
- **`LAST_VALUE` giving the current row.** That's the default frame. See [[FIRST_VALUE and LAST_VALUE]].

## Where to go next

[[OVER and PARTITION BY]], [[Window frames (ROWS and RANGE)]], [[ROW_NUMBER]], [[RANK and DENSE_RANK]], [[LAG and LEAD]], [[NTILE]], [[FIRST_VALUE and LAST_VALUE]].
