---
name: Recursive CTE
group: Combining queries
works_in: MySQL 8.0+, PostgreSQL
aliases: [WITH RECURSIVE]
from: Course Path
tags: [sql, sql-dictionary]
summary: A CTE that refers to itself, for chains, trees and number lists.
---

New to this? Start with the step-by-step guide: [[How CTEs work]].

## What it does

A recursive CTE builds its result **in rounds**. It starts with some rows, then keeps adding rows based on the rows from the round before, until a round adds nothing.

## Syntax

```sql
WITH RECURSIVE chain AS (
  SELECT …                      -- 1. starting rows
  UNION ALL
  SELECT … FROM chain JOIN …    -- 2. next rows, built from the previous round
)
SELECT * FROM chain
```

## How it behaves

1. Run the starting `SELECT`.
2. Run the second `SELECT` using only the rows from the last round.
3. Repeat step 2 until it returns no rows.

## NULLs and edge cases

- If nothing stops it, it runs forever. MySQL stops after 1000 rounds with an error (`cte_max_recursion_depth`). PostgreSQL keeps going.
- Always have a condition that eventually returns no rows (like `WHERE n < 10`).

## MySQL vs PostgreSQL

- Both need the word `RECURSIVE`.
- MySQL takes the column **type and width** from the starting rows. If text gets longer in later rounds, MySQL errors with "Data too long". Fix: `CAST(name AS CHAR(200))` in the starting `SELECT`.
- PostgreSQL is strict that every round has the **same type**. In PostgreSQL, `date + INTERVAL '1' DAY` gives a timestamp, not a date, so without the `CAST(… AS DATE)` in the example below PostgreSQL stops with *"column 1 has type date in non-recursive term but type timestamp without time zone overall"*.

## Examples

Everyone under Nam, at any depth, with their level:

<!-- run -->
```sql
WITH RECURSIVE team_tree AS (
  SELECT staff_id, name, 0 AS depth
  FROM staff WHERE name = 'Nam'
  UNION ALL
  SELECT s.staff_id, s.name, t.depth + 1
  FROM staff s
  JOIN team_tree t ON s.manager_id = t.staff_id
)
SELECT name, depth FROM team_tree ORDER BY depth
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | depth |
|---|---|
| Nam | 0 |
| Hoa | 1 |
| Tuan | 2 |

<!-- /out -->

Make a list of days, then fill in the missing sales day with 0:

<!-- run -->
```sql
WITH RECURSIVE days AS (
  SELECT DATE '2024-03-01' AS d
  UNION ALL
  SELECT CAST(d + INTERVAL '1' DAY AS DATE) FROM days WHERE d < DATE '2024-03-06'
)
SELECT days.d AS sale_date, COALESCE(s.amount, 0) AS amount
FROM days LEFT JOIN daily_sales s ON s.sale_date = days.d
ORDER BY days.d
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount |
|---|---|
| 2024-03-01 | 100 |
| 2024-03-02 | 120 |
| 2024-03-03 | 90 |
| 2024-03-04 | 0 |
| 2024-03-05 | 150 |
| 2024-03-06 | 130 |

<!-- /out -->

## Works well with

[[Self join]], [[GENERATE_SERIES]] (PostgreSQL's shortcut for number and date lists).
