---
name: CASE
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 2, Course 4
tags: [sql, sql-dictionary]
summary: If-then-else inside a query.
---

## What it does

`CASE` checks conditions from top to bottom and returns the value of the **first one that is true**.

## Syntax

```sql
CASE
  WHEN condition1 THEN result1
  WHEN condition2 THEN result2
  ELSE other_result
END
```

There is also a short form when you compare one value: `CASE team WHEN 'Red' THEN 1 WHEN 'Blue' THEN 2 END`.

## How it behaves

- It stops at the **first** true `WHEN`. Order matters.
- With no `ELSE`, anything that matches nothing becomes **NULL**.
- All results should be the same type (all numbers or all text).

## NULLs and edge cases

A NULL value makes `pts >= 80` unknown, so it falls through to `ELSE`. The short form `CASE pts WHEN NULL …` **never** matches; use `WHEN pts IS NULL` in the long form.

## MySQL vs PostgreSQL

Mixing types: `CASE WHEN … THEN 1 ELSE 'none' END` works in MySQL but errors in PostgreSQL.

## Works well with

- **Aggregates**, to count or add only some rows: `SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END)`. PostgreSQL also has [[FILTER]] for this.
- [[ORDER BY]], for a custom sort order.
- [[Pivoting rows into columns]].

## Examples

<!-- run -->
```sql
SELECT name, pts,
  CASE
    WHEN pts >= 90 THEN 'gold'
    WHEN pts >= 75 THEN 'silver'
    WHEN pts IS NULL THEN 'no score'
    ELSE 'bronze'
  END AS medal
FROM players
ORDER BY player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | medal |
|---|---|---|
| Ann | 90 | gold |
| Bo | 90 | gold |
| Cy | 70 | bronze |
| Di | 80 | silver |
| Ed | NULL | no score |
| Flo | 60 | bronze |

<!-- /out -->

Counting inside one query:

<!-- run -->
```sql
SELECT
  COUNT(*) AS all_orders,
  SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
  SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) AS completed_amount
FROM orders
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| all_orders | completed | completed_amount |
|---|---|---|
| 6 | 4 | 110.75 |

<!-- /out -->

## Common mistake

Putting the wider condition first. `WHEN pts >= 75 … WHEN pts >= 90 …` never reaches the second line, because 90 is already ≥ 75.
