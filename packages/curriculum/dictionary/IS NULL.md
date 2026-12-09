---
name: IS NULL
group: NULL handling
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: The only correct way to test for NULL.
---

## What it does

`x IS NULL` is true when `x` has no value. `x IS NOT NULL` is the opposite.

## How it behaves

NULL means "unknown", so `x = NULL` is also unknown (never true). That's why SQL needs a special test.

| Test | When pts is NULL | When pts is 90 |
|---|---|---|
| `pts = NULL` | unknown | unknown |
| `pts IS NULL` | **true** | false |
| `pts IS NOT NULL` | false | **true** |

## Examples

<!-- run -->
```sql
SELECT name FROM players WHERE pts = NULL
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

_(no rows)_

<!-- /out -->

<!-- run -->
```sql
SELECT name FROM players WHERE pts IS NULL
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name |
|---|
| Ed |

<!-- /out -->

## Works well with

- [[COALESCE]] to replace NULL with a value.
- [[IS DISTINCT FROM]] to compare two columns that may both be NULL.
- [[LEFT JOIN]]: `WHERE right_table.id IS NULL` finds rows with no match (see [[Anti join]]).
