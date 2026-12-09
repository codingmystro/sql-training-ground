---
name: TRUNC and TRUNCATE
group: Numbers and math
works_in: TRUNC is PostgreSQL only; MySQL uses TRUNCATE instead.
aliases: [TRUNC, TRUNCATE]
from: DataCamp Course 8
tags: [sql, sql-dictionary]
summary: Cuts off decimals without rounding.
---

## What it does

Keeps `n` decimal places and simply **drops** the rest. No rounding up.

## Syntax

```sql
TRUNC(x, n)       -- PostgreSQL (n is optional)
TRUNCATE(x, n)    -- MySQL (n is required)
```

## Examples

<!-- run: pg -->
```sql
SELECT TRUNC(2.789, 1) AS cut, ROUND(2.789, 1) AS rounded, TRUNC(-2.789) AS cut_negative
```

<!-- out -->
**PostgreSQL result:**

| cut | rounded | cut_negative |
|---|---|---|
| 2.7 | 2.8 | -2 |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT TRUNCATE(2.789, 1) AS cut, ROUND(2.789, 1) AS rounded, TRUNCATE(-2.789, 0) AS cut_negative
```

<!-- out -->
**MySQL result:**

| cut | rounded | cut_negative |
|---|---|---|
| 2.7 | 2.8 | -2 |

<!-- /out -->

Negative numbers are cut **toward zero** (−2.789 → −2), unlike [[CEIL and FLOOR|FLOOR]], which goes down to −3.

## Works well with

Grouping numbers into bins: `TRUNC(pts, -1)` puts 70–79 into 70, 80–89 into 80. (MySQL: `TRUNCATE(pts, -1)`.)

## Common mistake

Confusing it with `DATE_TRUNC`, which cuts **dates**. See [[DATE_TRUNC]].
