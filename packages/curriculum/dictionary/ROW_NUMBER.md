---
name: ROW_NUMBER
group: Window functions
works_in: MySQL 8.0+, PostgreSQL (not in MySQL 5.7 or older)
from: DataCamp Course 5
tags: [sql, sql-dictionary]
summary: Numbers the rows 1, 2, 3 … in each group. Never gives two rows the same number.
---

New to this? Start with the step-by-step guide: [[How window functions work]].

## What it does

Numbers the rows 1, 2, 3 … inside each group, in the order you choose. Rows are **never** given the same number, even when they tie.

## Syntax

```sql
ROW_NUMBER() OVER (PARTITION BY group_column ORDER BY sort_column)
```

`PARTITION BY` is optional. Without it, the whole result is one group. See [[OVER and PARTITION BY]].

## How it behaves, next to its cousins

<!-- run -->
```sql
SELECT name, pts,
       ROW_NUMBER() OVER (ORDER BY pts DESC) AS row_num,
       RANK()       OVER (ORDER BY pts DESC) AS rank_num,
       DENSE_RANK() OVER (ORDER BY pts DESC) AS dense_num
FROM players
WHERE team = 'Red'
ORDER BY row_num
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | row_num | rank_num | dense_num |
|---|---|---|---|---|
| Ann | 90 | 1 | 1 | 1 |
| Bo | 90 | 2 | 1 | 1 |
| Cy | 70 | 3 | 3 | 2 |

<!-- /out -->

- **ROW_NUMBER:** always unique. Ann and Bo tie, but one of them still gets 2.
- **RANK:** ties share a number, then it **skips** (1, 1, 3).
- **DENSE_RANK:** ties share a number, **no skip** (1, 1, 2).

## NULLs and edge cases

- With a tie, **which** row gets 1 is not guaranteed. Add a tie-breaker: `ORDER BY pts DESC, name`.
- You **can't** use it in `WHERE` directly. Wrap it in a subquery or [[CTE (WITH)|CTE]] first, then filter `WHERE rn = 1`.

## MySQL vs PostgreSQL

NULLs sort to different ends (see [[ORDER BY]]). Who is first in team Blue?

<!-- run -->
```sql
SELECT name, pts, ROW_NUMBER() OVER (ORDER BY pts DESC) AS rn
FROM players WHERE team = 'Blue'
ORDER BY rn
```

<!-- out -->
**MySQL result:**

| name | pts | rn |
|---|---|---|
| Di | 80 | 1 |
| Ed | NULL | 2 |

**PostgreSQL result:**

| name | pts | rn |
|---|---|---|
| Ed | NULL | 1 |
| Di | 80 | 2 |

<!-- /out -->

PostgreSQL treats NULL as bigger than every number, so it comes first in `DESC`. Fix in PostgreSQL: `ORDER BY pts DESC NULLS LAST`. A fix that works in both: `ORDER BY pts IS NULL, pts DESC`.

Also: MySQL won't let you call a column `row_number` or `rank` without quotes, because those are reserved words there. Pick names like `rn` or `row_num`.

## Examples

Latest order of each customer:

<!-- run -->
```sql
WITH numbered AS (
  SELECT customer, order_id, ordered_at,
         ROW_NUMBER() OVER (PARTITION BY customer ORDER BY ordered_at DESC) AS rn
  FROM orders
)
SELECT customer, order_id, ordered_at FROM numbered WHERE rn = 1 ORDER BY customer
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | order_id | ordered_at |
|---|---|---|
| Ann | 102 | 2024-01-20 18:30:00 |
| Bo | 105 | 2024-02-14 20:45:00 |
| Cy | 104 | 2024-02-02 08:05:00 |
| Di | 106 | 2024-02-29 23:59:59 |

<!-- /out -->

## Works well with

[[CTE (WITH)]] to filter on the number, [[RANK and DENSE_RANK]] when ties should share a place.
