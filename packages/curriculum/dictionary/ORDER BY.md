---
name: ORDER BY
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: Sorts the result. NULLs sort to different ends in MySQL and PostgreSQL.
---

## What it does

Sorts the result rows. `ASC` (small to big) is the default, `DESC` is big to small.

## Syntax

```sql
ORDER BY col1 DESC, col2 ASC
```

## How it behaves

- Sorts by the first column, then uses the second to break ties, and so on.
- **Without `ORDER BY`, the order of rows is not guaranteed**, even if it looks sorted today.
- Text sorts alphabetically, dates sort from old to new.

## MySQL vs PostgreSQL

This is a real difference. NULL is treated as:

| | MySQL | PostgreSQL |
|---|---|---|
| NULL counts as | smaller than everything | **bigger** than everything |
| `ASC` puts NULLs | first | last |
| `DESC` puts NULLs | last | **first** |

PostgreSQL lets you say where they go: `ORDER BY pts DESC NULLS LAST`. MySQL has no `NULLS LAST`; use `ORDER BY pts IS NULL, pts DESC` instead (that trick also works in PostgreSQL).

## Examples

<!-- run -->
```sql
SELECT name, pts FROM players ORDER BY pts DESC, name
```

<!-- out -->
**MySQL result:**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |
| Cy | 70 |
| Flo | 60 |
| Ed | NULL |

**PostgreSQL result:**

| name | pts |
|---|---|
| Ed | NULL |
| Ann | 90 |
| Bo | 90 |
| Di | 80 |
| Cy | 70 |
| Flo | 60 |

<!-- /out -->

The same order in both databases:

<!-- run -->
```sql
SELECT name, pts FROM players ORDER BY pts IS NULL, pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |
| Cy | 70 |
| Flo | 60 |
| Ed | NULL |

<!-- /out -->

## Works well with

- [[LIMIT and OFFSET]] for "top N".
- [[ROW_NUMBER]] and other window functions, which have their own `ORDER BY` inside `OVER (...)`.
