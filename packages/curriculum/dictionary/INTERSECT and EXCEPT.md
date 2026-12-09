---
name: INTERSECT and EXCEPT
group: Combining queries
works_in: PostgreSQL; MySQL 8.0.31+
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Rows in both results (INTERSECT), or in the first but not the second (EXCEPT).
---

## What it does

- `A INTERSECT B`: rows that appear in **both** A and B.
- `A EXCEPT B`: rows in A that are **not** in B.

Both remove duplicates. Same column rules as [[UNION and UNION ALL]].

## NULLs and edge cases

Unlike `=` and `NOT IN`, these treat two NULLs as **the same**. That makes `EXCEPT` a NULL-safe way to find "missing" values.

## MySQL vs PostgreSQL

MySQL only has them since 8.0.31 (the app's MySQL is newer, so they work).

## Examples

Teams in the `teams` table that no player is on:

<!-- run -->
```sql
SELECT team FROM teams
EXCEPT
SELECT team FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team |
|---|
| Green |

<!-- /out -->

Names that are both a customer and a player:

<!-- run -->
```sql
SELECT customer AS name FROM orders
INTERSECT
SELECT name FROM players
ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name |
|---|
| Ann |
| Bo |
| Cy |
| Di |

<!-- /out -->

## Works well with

[[Anti join]] (`EXCEPT` is one more way to write it, when you only need the key columns).
