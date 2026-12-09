---
name: COALESCE
group: NULL handling
works_in: MySQL, PostgreSQL
aliases: [IFNULL]
from: DataCamp Course 5, Course 8
tags: [sql, sql-dictionary]
summary: Gives back the first value that is not NULL.
---

## What it does

Looks at its inputs from left to right and gives back the **first one that is not NULL**.
Think of it as "use this, and if it's empty, use that instead".

## Syntax

```sql
COALESCE(value1, value2, ..., valueN)
```

## How it behaves

| Input | Result | Why |
|---|---|---|
| `COALESCE(NULL, NULL, 'b', 'c')` | `b` | `b` is the first non-NULL |
| `COALESCE(NULL, NULL)` | `NULL` | nothing non-NULL to pick |
| `COALESCE(0, 5)` | `0` | 0 is a real value, not NULL |

## NULLs and edge cases

- If **every** input is NULL, the result is NULL.
- An empty text `''` and the number `0` are **not** NULL, so COALESCE keeps them.

## MySQL vs PostgreSQL

- **Mixed types:** PostgreSQL wants all inputs to be the same type. MySQL quietly converts.

<!-- run -->
```sql
SELECT name, COALESCE(pts, 'no score') AS pts FROM players WHERE player_id IN (4, 5) ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| name | pts |
|---|---|
| Di | 80 |
| Ed | no score |

**PostgreSQL result:**

Error: `invalid input syntax for type integer: "no score"`

<!-- /out -->

Fix for both: turn the number into text first, `COALESCE(CAST(pts AS CHAR), 'no score')` in MySQL or `COALESCE(pts::text, 'no score')` in PostgreSQL. See [[CAST]].
- MySQL also has `IFNULL(a, b)`, which is COALESCE with exactly two inputs. PostgreSQL doesn't have `IFNULL`.

## Works well with

- **LEFT JOIN + SUM:** a row with no match gets `SUM(...) = NULL`. `COALESCE(SUM(amount), 0)` turns that into 0. See [[LEFT JOIN]].
- **COUNT:** you never need it there. [[COUNT]] already returns 0, never NULL.
- [[NULLIF]] is the opposite: it **makes** a NULL.

## Examples

<!-- run -->
```sql
SELECT order_id, amount, COALESCE(amount, 0) AS amount_or_zero FROM orders ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | amount | amount_or_zero |
|---|---|---|
| 101 | 25.50 | 25.50 |
| 102 | 40.00 | 40.00 |
| 103 | NULL | 0.00 |
| 104 | 12.25 | 12.25 |
| 105 | 60.00 | 60.00 |
| 106 | 33.00 | 33.00 |

_PostgreSQL shows the same numbers with more decimal places._

<!-- /out -->

Total spent per team, including Green with no players:

<!-- run -->
```sql
SELECT t.team, SUM(p.pts) AS raw_sum, COALESCE(SUM(p.pts), 0) AS total
FROM teams t LEFT JOIN players p ON p.team = t.team
GROUP BY t.team ORDER BY t.team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | raw_sum | total |
|---|---|---|
| Blue | 80 | 80 |
| Green | NULL | 0 |
| Red | 250 | 250 |

<!-- /out -->

## Common mistake

Putting COALESCE **inside** an average. `AVG(COALESCE(pts, 0))` counts Ed's missing score as 0 and pulls the average down. `AVG(pts)` skips him. Decide which one the question means:

<!-- run -->
```sql
SELECT AVG(pts) AS skip_missing, AVG(COALESCE(pts, 0)) AS missing_as_zero FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| skip_missing | missing_as_zero |
|---|---|
| 78.0000 | 65.0000 |

_PostgreSQL shows the same numbers with more decimal places._

<!-- /out -->
