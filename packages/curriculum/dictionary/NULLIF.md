---
name: NULLIF
group: NULL handling
works_in: MySQL, PostgreSQL
from: Course Path
tags: [sql, sql-dictionary]
summary: Turns a value into NULL when it equals something. Mostly used to avoid dividing by zero.
---

## What it does

`NULLIF(a, b)` gives back **NULL if a equals b**, otherwise it gives back `a`.

## Syntax

```sql
NULLIF(value, value_to_turn_into_null)
```

## How it behaves

| Input | Result |
|---|---|
| `NULLIF(3, 3)` | `NULL` |
| `NULLIF(3, 4)` | `3` |
| `NULLIF('', '')` | `NULL` (handy to treat empty text as missing) |

## MySQL vs PostgreSQL

This is the big one. Dividing by zero acts differently:

<!-- run -->
```sql
SELECT 10 / 0 AS plain_divide
```

<!-- out -->
**MySQL result:**

| plain_divide |
|---|
| NULL |

_MySQL warning: Division by 0_

**PostgreSQL result:**

Error: `division by zero`

<!-- /out -->

<!-- run -->
```sql
SELECT 10 / NULLIF(0, 0) AS safe_divide
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| safe_divide |
|---|
| NULL |

<!-- /out -->

So `x / NULLIF(y, 0)` is the safe way to divide in **both** databases.

## Works well with

- [[COALESCE]]: `COALESCE(x / NULLIF(y, 0), 0)` means "divide, and show 0 when y is 0".
- [[ROUND]]: `ROUND(100.0 * part / NULLIF(total, 0), 2)` for percentages.

## Examples

Share of completed orders per customer, safe even if someone had 0 orders:

<!-- run -->
```sql
SELECT customer,
       ROUND(100.0 * SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 1) AS pct_completed
FROM orders
GROUP BY customer
ORDER BY customer
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | pct_completed |
|---|---|
| Ann | 100.0 |
| Bo | 0.0 |
| Cy | 100.0 |
| Di | 100.0 |

<!-- /out -->
