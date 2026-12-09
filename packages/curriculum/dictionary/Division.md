---
name: Division
group: Numbers and math
works_in: MySQL, PostgreSQL (they behave differently)
aliases: [DIV, Integer division]
from: DataCamp Course 8, Course Path
tags: [sql, sql-dictionary]
summary: Whole number ÷ whole number gives a whole number in PostgreSQL, a decimal in MySQL.
---

## What it does

`a / b` divides. What you get back depends on the database and the types.

## MySQL vs PostgreSQL

This is one of the biggest traps when you switch between the two:

<!-- run -->
```sql
SELECT 7 / 2 AS a, 7 / 2.0 AS b, 1 / 3 AS c
```

<!-- out -->
**MySQL result:**

| a | b | c |
|---|---|---|
| 3.5000 | 3.5000 | 0.3333 |

**PostgreSQL result:**

| a | b | c |
|---|---|---|
| 3 | 3.5000000000000000 | 0 |

<!-- /out -->

- **PostgreSQL:** whole ÷ whole = **whole**, rounded toward zero. `7 / 2 = 3`, and `1 / 3 = 0`.
- **MySQL:** `/` always gives a decimal. For whole-number division MySQL has `DIV`: `7 DIV 2 = 3`.

To get a decimal in both, make one side a decimal: `7 / 2.0`, `100.0 * part / total`, or `CAST(part AS DECIMAL(10,2)) / total`.

## NULLs and edge cases

- Dividing by 0: MySQL gives NULL with a warning, PostgreSQL stops with an error. See [[NULLIF]].
- Anything divided by NULL is NULL.

## Examples

Share of all points per player. With only whole numbers, PostgreSQL throws the decimals away (23 instead of 23.08):

<!-- run -->
```sql
SELECT name, pts,
       pts * 100 / 390 AS whole_numbers,
       ROUND(pts * 100.0 / 390, 1) AS pct
FROM players WHERE pts IS NOT NULL ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| name | pts | whole_numbers | pct |
|---|---|---|---|
| Ann | 90 | 23.0769 | 23.1 |
| Bo | 90 | 23.0769 | 23.1 |
| Cy | 70 | 17.9487 | 17.9 |
| Di | 80 | 20.5128 | 20.5 |
| Flo | 60 | 15.3846 | 15.4 |

**PostgreSQL result:**

| name | pts | whole_numbers | pct |
|---|---|---|---|
| Ann | 90 | 23 | 23.1 |
| Bo | 90 | 23 | 23.1 |
| Cy | 70 | 17 | 17.9 |
| Di | 80 | 20 | 20.5 |
| Flo | 60 | 15 | 15.4 |

<!-- /out -->

## Common mistake

Writing `COUNT(x) / COUNT(*)` for a rate. Both counts are whole numbers, so PostgreSQL gives 0. Write `100.0 * COUNT(x) / COUNT(*)` or use [[AVG]] of a [[CASE]].
