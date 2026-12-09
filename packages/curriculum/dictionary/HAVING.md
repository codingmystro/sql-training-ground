---
name: HAVING
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Like WHERE, but for groups. Runs after GROUP BY.
---

## What it does

`HAVING` keeps only the **groups** that pass a condition. It's the place for conditions on `COUNT()`, `SUM()` and other aggregates.

## Syntax

```sql
SELECT group_col, COUNT(*)
FROM table
GROUP BY group_col
HAVING COUNT(*) >= 2
```

## How it behaves

| | WHERE | HAVING |
|---|---|---|
| Runs | before grouping | after grouping |
| Checks | each row | each group |
| Can use `COUNT()`, `SUM()` | no | yes |

## Examples

Teams with at least 2 players:

<!-- run -->
```sql
SELECT team, COUNT(*) AS players
FROM players
GROUP BY team
HAVING COUNT(*) >= 2
ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | players |
|---|---|
| Blue | 2 |
| Red | 3 |

<!-- /out -->

Putting the aggregate in `WHERE` fails:

<!-- run -->
```sql
SELECT team, COUNT(*) FROM players WHERE COUNT(*) >= 2 GROUP BY team
```

<!-- out -->
**MySQL result:**

Error: `Invalid use of group function`

**PostgreSQL result:**

Error: `aggregate functions are not allowed in WHERE`

<!-- /out -->

## Common mistake

Putting a plain row filter in `HAVING` (like `HAVING team = 'Red'`). It may work, but it belongs in [[WHERE]], which throws rows away earlier and is clearer.
