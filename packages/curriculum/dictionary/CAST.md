---
name: CAST
group: Types and JSON
works_in: "CAST in MySQL and PostgreSQL. The :: shortcut is PostgreSQL only."
aliases: ["::", CONVERT]
from: DataCamp Course 6, Course 8, Course Path
tags: [sql, sql-dictionary]
summary: Change a value from one type to another (text → number, timestamp → date…).
---

## What it does

Turns a value into another type: `CAST('42' AS INTEGER)` → the number 42.

## Syntax

```sql
CAST(value AS type)   -- both
value::type           -- PostgreSQL shortcut
```

## MySQL vs PostgreSQL

**The type names you may use in `CAST` are different:**

| You want | MySQL | PostgreSQL |
|---|---|---|
| whole number | `SIGNED` (or `UNSIGNED`) | `INTEGER`, `INT`, `BIGINT` |
| decimal | `DECIMAL(10,2)` | `NUMERIC(10,2)` or `DECIMAL(10,2)` |
| text | `CHAR` | `TEXT`, `VARCHAR` |
| date | `DATE` | `DATE` |

`DATE` and `DECIMAL(10,2)` work in both, which makes them the safest choices.

<!-- run -->
```sql
SELECT CAST('42' AS INTEGER) AS n
```

<!-- out -->
**MySQL result:**

Error: `You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'INTEGER) AS n' at line 1`

**PostgreSQL result:**

| n |
|---|
| 42 |

<!-- /out -->

<!-- run -->
```sql
SELECT CAST('42' AS SIGNED) AS n
```

<!-- out -->
**MySQL result:**

| n |
|---|
| 42 |

**PostgreSQL result:**

Error: `type "signed" does not exist`

<!-- /out -->

**Bad input:** MySQL turns text that isn't a number into 0 (with a warning). PostgreSQL stops with an error:

<!-- run -->
```sql
SELECT CAST('abc' AS DECIMAL(10,2)) AS n
```

<!-- out -->
**MySQL result:**

| n |
|---|
| 0.00 |

_MySQL warning: Truncated incorrect DECIMAL value: 'abc'_

**PostgreSQL result:**

Error: `invalid input syntax for type numeric: "abc"`

<!-- /out -->

## Examples

Timestamp to date, to group by day:

<!-- run -->
```sql
SELECT CAST(ordered_at AS DATE) AS day_, COUNT(*) AS orders
FROM orders GROUP BY CAST(ordered_at AS DATE) ORDER BY day_
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| day_ | orders |
|---|---|
| 2024-01-05 | 1 |
| 2024-01-20 | 1 |
| 2024-01-21 | 1 |
| 2024-02-02 | 1 |
| 2024-02-14 | 1 |
| 2024-02-29 | 1 |

<!-- /out -->

Avoiding whole-number division in PostgreSQL (see [[Division]]):

<!-- run: pg -->
```sql
SELECT 7 / 2 AS plain, 7::numeric / 2 AS with_cast
```

<!-- out -->
**PostgreSQL result:**

| plain | with_cast |
|---|---|
| 3 | 3.5000000000000000 |

<!-- /out -->

## Works well with

[[ROUND]] (PostgreSQL needs `::numeric` before rounding a float), [[STRING_AGG and GROUP_CONCAT|STRING_AGG]] (needs text), [[COALESCE]] (needs matching types in PostgreSQL).
