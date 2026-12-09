---
name: WHERE
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: Keeps only the rows where a condition is true.
---

## What it does

`WHERE` checks each row against a condition and keeps the row only when the condition is **true**.

## Syntax

```sql
SELECT columns
FROM table
WHERE condition
```

## How it behaves

- A condition can be **true**, **false** or **unknown**. Anything compared with NULL is unknown.
- `WHERE` keeps **only true** rows. False and unknown rows are both dropped.
- It runs **before** grouping, so it can't use `COUNT()`, `SUM()` and friends. See [[HAVING]] and [[How SQL runs a query]].

## NULLs and edge cases

`pts = NULL` is never true, not even for Ed, whose points are NULL. Use [[IS NULL]] instead.

## Works well with

- [[AND, OR and NOT]] to combine conditions.
- [[IN and NOT IN]], [[BETWEEN]], [[LIKE and ILIKE]] for common tests.

## Examples

<!-- run -->
```sql
SELECT name, pts FROM players WHERE pts >= 80 ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |

<!-- /out -->

Ed (NULL) is not in the list, and neither is he when you flip the test:

<!-- run -->
```sql
SELECT name, pts FROM players WHERE NOT (pts >= 80) ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Cy | 70 |
| Flo | 60 |

<!-- /out -->

## Common mistake

Expecting "rows that match" plus "rows that don't match" to add up to all rows. With NULLs they don't: Ed is in neither list above.
