---
name: IS DISTINCT FROM
group: NULL handling
works_in: PostgreSQL only. MySQL uses the <=> operator instead.
from: Course Path
tags: [sql, sql-dictionary]
summary: A "not equal" that treats two NULLs as the same.
---

## What it does

`a IS DISTINCT FROM b` is like `a <> b`, but it **never returns unknown**:

| a | b | `a <> b` | `a IS DISTINCT FROM b` |
|---|---|---|---|
| 1 | 2 | true | true |
| 1 | 1 | false | false |
| 1 | NULL | unknown | **true** |
| NULL | NULL | unknown | **false** |

`IS NOT DISTINCT FROM` is the matching "equal" that treats NULL = NULL as true.

## MySQL vs PostgreSQL

- MySQL 8.0 does **not** have `IS DISTINCT FROM` (the first example below fails there).
- MySQL's own way is the `<=>` operator ("NULL-safe equal"). `a <=> b` means `a IS NOT DISTINCT FROM b`, and `NOT (a <=> b)` means `a IS DISTINCT FROM b`.
- PostgreSQL doesn't have `<=>`.

## Examples

Did the value change? Compare a column with a value that may be NULL:

<!-- run -->
```sql
SELECT name, pts, pts <> 90 AS plain_not_equal, pts IS DISTINCT FROM 90 AS distinct_from
FROM players ORDER BY player_id
```

<!-- out -->
**MySQL result:**

Error: `You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near 'DISTINCT FROM 90 AS distinct_from`

**PostgreSQL result:**

| name | pts | plain_not_equal | distinct_from |
|---|---|---|---|
| Ann | 90 | f | f |
| Bo | 90 | f | f |
| Cy | 70 | t | t |
| Di | 80 | t | t |
| Ed | NULL | NULL | t |
| Flo | 60 | t | t |

<!-- /out -->

The same check in MySQL. Note that MySQL shows true/false as 1/0, PostgreSQL as t/f:

<!-- run: mysql -->
```sql
SELECT name, pts, pts <> 90 AS plain_not_equal, NOT (pts <=> 90) AS distinct_from
FROM players ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| name | pts | plain_not_equal | distinct_from |
|---|---|---|---|
| Ann | 90 | 0 | 0 |
| Bo | 90 | 0 | 0 |
| Cy | 70 | 1 | 1 |
| Di | 80 | 1 | 1 |
| Ed | NULL | NULL | 1 |
| Flo | 60 | 1 | 1 |

<!-- /out -->

## Common mistake

Writing `WHERE old_value <> new_value` to find changed rows. Rows that changed from NULL to something (or back) are missed.
