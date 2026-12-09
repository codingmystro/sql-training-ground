---
name: Statistics functions
group: Aggregate functions
works_in: MySQL, PostgreSQL (CORR is PostgreSQL only)
aliases: [STDDEV, STDDEV_SAMP, STDDEV_POP, VARIANCE, VAR_SAMP, VAR_POP, CORR]
from: DataCamp Course 7, Course 8
tags: [sql, sql-dictionary]
summary: Spread (standard deviation, variance) and correlation.
---

## What it does

| Function | Gives |
|---|---|
| `STDDEV_SAMP(x)` | standard deviation of a **sample** (divide by n − 1) |
| `STDDEV_POP(x)` | standard deviation of the **whole population** (divide by n) |
| `VAR_SAMP(x)`, `VAR_POP(x)` | the same for variance (the standard deviation squared) |
| `CORR(x, y)` | correlation between −1 and 1 (PostgreSQL only) |

## MySQL vs PostgreSQL

**The plain names mean different things.** This is a real trap:

| | MySQL | PostgreSQL |
|---|---|---|
| `STDDEV(x)` | **population** | **sample** |
| `VARIANCE(x)` | **population** | **sample** |

Always write the `_SAMP` or `_POP` name, which means the same thing in both.

<!-- run -->
```sql
SELECT ROUND(STDDEV(pts), 2) AS plain_stddev,
       ROUND(STDDEV_SAMP(pts), 2) AS sample,
       ROUND(STDDEV_POP(pts), 2) AS population
FROM players
```

<!-- out -->
**MySQL result:**

| plain_stddev | sample | population |
|---|---|---|
| 11.66 | 13.04 | 11.66 |

**PostgreSQL result:**

| plain_stddev | sample | population |
|---|---|---|
| 13.04 | 13.04 | 11.66 |

<!-- /out -->

## NULLs and edge cases

- NULLs are skipped.
- With only one value, the sample versions give NULL (you can't divide by n − 1 = 0).

## Examples

Does a bigger order come later in time? Correlation of amount with order id:

<!-- run: pg -->
```sql
SELECT ROUND(CORR(amount, order_id)::numeric, 3) AS corr FROM orders
```

<!-- out -->
**PostgreSQL result:**

| corr |
|---|
| 0.257 |

<!-- /out -->
