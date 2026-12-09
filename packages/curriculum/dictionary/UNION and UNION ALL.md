---
name: UNION and UNION ALL
group: Combining queries
works_in: MySQL, PostgreSQL
aliases: [UNION ALL]
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Stack the results of two queries on top of each other.
---

## What it does

Puts the rows of the second query **under** the rows of the first.

- `UNION ALL` keeps every row, duplicates too.
- `UNION` removes duplicates (which takes extra work).

## How it behaves

- Both queries must have the **same number of columns**, in a matching order and type.
- The column **names** come from the first query.
- One `ORDER BY` at the very end sorts the whole stacked result.

## Examples

<!-- run -->
```sql
SELECT team FROM players
UNION
SELECT team FROM teams
ORDER BY team
```

<!-- out -->
**MySQL result:**

| team |
|---|
| NULL |
| Blue |
| Green |
| Red |

**PostgreSQL result:**

| team |
|---|
| Blue |
| Green |
| Red |
| NULL |

<!-- /out -->

<!-- run -->
```sql
SELECT 'player' AS source, name FROM players WHERE team = 'Blue'
UNION ALL
SELECT 'staff', name FROM staff WHERE manager_id IS NULL
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| source | name |
|---|---|
| player | Di |
| player | Ed |
| staff | Mai |

<!-- /out -->

## Common mistake

Using `UNION` when you mean `UNION ALL`. If two rows are really different events that happen to look the same (two orders of 10.00 by the same person), `UNION` silently merges them and your totals drop.

## Works well with

[[INTERSECT and EXCEPT]], [[FULL JOIN]] (the MySQL workaround).
