---
name: ROUND
group: Numbers and math
works_in: MySQL, PostgreSQL
from: DataCamp Course 2, Course 4
tags: [sql, sql-dictionary]
summary: Rounds a number to a number of decimal places.
---

## What it does

`ROUND(x, n)` rounds `x` to `n` decimal places. `n` can be left out (0 places) or be negative (round to tens, hundreds…).

## How it behaves

<!-- run -->
```sql
SELECT ROUND(2.345, 2) AS a, ROUND(2.5) AS b, ROUND(-2.5) AS c, ROUND(1234, -2) AS d
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| a | b | c | d |
|---|---|---|---|
| 2.35 | 3 | -3 | 1200 |

<!-- /out -->

Halves are rounded **away from zero**: 2.5 → 3, −2.5 → −3.

## MySQL vs PostgreSQL

**Floating-point numbers** (`REAL`, `DOUBLE`, results of some maths) behave differently:

- PostgreSQL has no `ROUND(double, 2)`. It errors with *function round(double precision, integer) does not exist*. Cast to `numeric` first.
- Exact decimals (`DECIMAL` / `NUMERIC`) work the same in both.

<!-- run: pg -->
```sql
SELECT ROUND(CAST(2.345 AS double precision), 2)
```

<!-- out -->
**PostgreSQL result:**

Error: `function round(double precision, integer) does not exist`

<!-- /out -->

<!-- run: pg -->
```sql
SELECT ROUND(CAST(2.345 AS double precision)::numeric, 2)
```

<!-- out -->
**PostgreSQL result:**

| round |
|---|
| 2.35 |

<!-- /out -->

## NULLs and edge cases

`ROUND(NULL, 2)` is NULL.

## Works well with

[[AVG]] (round at the very end), [[Division]], [[TRUNC and TRUNCATE]] (cut off without rounding).

## Common mistake

Rounding too early. `SUM(ROUND(x, 2))` and `ROUND(SUM(x), 2)` can give different totals. Round once, at the end.
