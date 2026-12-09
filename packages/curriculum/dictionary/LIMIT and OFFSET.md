---
name: LIMIT and OFFSET
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: Keep only the first N rows, optionally after skipping some.
---

## What it does

- `LIMIT n` keeps the first `n` rows.
- `OFFSET k` skips the first `k` rows before that.

## Syntax

```sql
ORDER BY col DESC
LIMIT 3 OFFSET 1
```

## How it behaves

- It runs **last**, after sorting. Without [[ORDER BY]], "first" means "whatever came out first".
- It doesn't care about ties. If two rows tie for 3rd place, `LIMIT 3` keeps one of them and drops the other.

## MySQL vs PostgreSQL

- Both accept `LIMIT n OFFSET k`. MySQL also accepts the short form `LIMIT k, n` (skip first!). PostgreSQL doesn't.
- PostgreSQL also accepts the standard `FETCH FIRST n ROWS ONLY`. MySQL doesn't.

## Examples

Top 2 scorers. Careful: PostgreSQL puts NULL first when sorting `DESC` (see [[ORDER BY]]), so Ed sneaks in there:

<!-- run -->
```sql
SELECT name, pts FROM players ORDER BY pts DESC, name LIMIT 2
```

<!-- out -->
**MySQL result:**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |

**PostgreSQL result:**

| name | pts |
|---|---|
| Ed | NULL |
| Ann | 90 |

<!-- /out -->

Drop the NULLs first and both agree:

<!-- run -->
```sql
SELECT name, pts FROM players WHERE pts IS NOT NULL ORDER BY pts DESC, name LIMIT 2
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |

<!-- /out -->

Third highest **different** score (skip 2 values, take 1):

<!-- run -->
```sql
SELECT DISTINCT pts FROM players WHERE pts IS NOT NULL ORDER BY pts DESC LIMIT 1 OFFSET 2
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| pts |
|---|
| 70 |

<!-- /out -->

If there is no such row, you get no rows, not a NULL. To get NULL instead, wrap it: `SELECT (SELECT … LIMIT 1 OFFSET 2) AS third`.

## Common mistake

Using `LIMIT` for "top per group" (like the best player of each team). `LIMIT` works on the whole result. Use [[ROW_NUMBER]] or [[RANK and DENSE_RANK]] with `PARTITION BY`.
