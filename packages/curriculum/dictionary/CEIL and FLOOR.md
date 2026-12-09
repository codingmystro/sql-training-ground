---
name: CEIL and FLOOR
group: Numbers and math
works_in: MySQL, PostgreSQL
aliases: [CEIL, CEILING, FLOOR]
from: DataCamp Course 8
tags: [sql, sql-dictionary]
summary: Round up (CEIL) or down (FLOOR) to a whole number.
---

## What it does

- `CEIL(x)` (or `CEILING(x)`): the smallest whole number **≥ x**. Always rounds **up**.
- `FLOOR(x)`: the biggest whole number **≤ x**. Always rounds **down**.

## Examples

<!-- run -->
```sql
SELECT CEIL(2.1) AS ceil_pos, FLOOR(2.9) AS floor_pos, CEIL(-2.1) AS ceil_neg, FLOOR(-2.1) AS floor_neg
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| ceil_pos | floor_pos | ceil_neg | floor_neg |
|---|---|---|---|
| 3 | 2 | -2 | -3 |

<!-- /out -->

How many boxes of 4 do we need for 10 items?

<!-- run -->
```sql
SELECT CEIL(10 / 4.0) AS boxes
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| boxes |
|---|
| 3 |

<!-- /out -->

Note the `4.0`. In PostgreSQL `10 / 4` is already `2` before CEIL sees it. See [[Division]].

## Works well with

Putting values into buckets of a fixed size: `FLOOR(pts / 10.0) * 10` → 70, 80, 90.
