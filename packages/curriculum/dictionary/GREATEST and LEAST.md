---
name: GREATEST and LEAST
group: Numbers and math
works_in: MySQL, PostgreSQL
from: Course Path
tags: [sql, sql-dictionary]
summary: The largest or smallest of several values in the same row.
---

## What it does

`GREATEST(a, b, c)` picks the biggest of the values you list, `LEAST(a, b, c)` the smallest. It works **across** a row, unlike [[MIN and MAX]], which work **down** a column.

## MySQL vs PostgreSQL

NULLs are where they differ:

| | MySQL | PostgreSQL |
|---|---|---|
| `GREATEST(5, NULL)` | **NULL** | 5 (NULLs ignored) |

<!-- run -->
```sql
SELECT GREATEST(5, 9, 2) AS biggest, LEAST(5, 9, 2) AS smallest, GREATEST(5, NULL) AS with_null
```

<!-- out -->
**MySQL result:**

| biggest | smallest | with_null |
|---|---|---|
| 9 | 2 | NULL |

**PostgreSQL result:**

| biggest | smallest | with_null |
|---|---|---|
| 9 | 2 | 5 |

<!-- /out -->

To get the same answer in both, replace NULLs first: `GREATEST(COALESCE(a, 0), COALESCE(b, 0))`.

## Examples

A cap: points, but never more than 85:

<!-- run -->
```sql
SELECT name, pts, LEAST(pts, 85) AS capped FROM players ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| name | pts | capped |
|---|---|---|
| Ann | 90 | 85 |
| Bo | 90 | 85 |
| Cy | 70 | 70 |
| Di | 80 | 80 |
| Ed | NULL | NULL |
| Flo | 60 | 60 |

**PostgreSQL result:**

| name | pts | capped |
|---|---|---|
| Ann | 90 | 85 |
| Bo | 90 | 85 |
| Cy | 70 | 70 |
| Di | 80 | 80 |
| Ed | NULL | 85 |
| Flo | 60 | 60 |

<!-- /out -->

Look at Ed: PostgreSQL gave him 85 points he never scored, because it ignored his NULL.
