---
name: Anti join
group: Joins
works_in: MySQL, PostgreSQL
from: DataCamp Course 3, Course Path
tags: [sql, sql-dictionary]
summary: Find rows that have NO match in another table.
---

## What it does

An anti join keeps rows from table A that have **no** matching row in table B. ("Customers who never ordered", "teams with no players".)
SQL has no `ANTI JOIN` keyword. There are three ways to write it:

| Way | Safe with NULLs? |
|---|---|
| `WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.key = a.key)` | yes |
| `LEFT JOIN b ON b.key = a.key WHERE b.key IS NULL` | yes |
| `WHERE a.key NOT IN (SELECT key FROM b)` | **no**, breaks if `b.key` has a NULL |

## Examples

Teams with no players, all three ways:

<!-- run -->
```sql
SELECT t.team FROM teams t
WHERE NOT EXISTS (SELECT 1 FROM players p WHERE p.team = t.team)
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team |
|---|
| Green |

<!-- /out -->

<!-- run -->
```sql
SELECT t.team FROM teams t
LEFT JOIN players p ON p.team = t.team
WHERE p.player_id IS NULL
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team |
|---|
| Green |

<!-- /out -->

<!-- run -->
```sql
SELECT t.team FROM teams t
WHERE t.team NOT IN (SELECT team FROM players)
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

_(no rows)_

<!-- /out -->

The third one returns nothing, because Flo's team is NULL. See [[IN and NOT IN]].

## Common mistake

In the LEFT JOIN version, testing a column that can be NULL even when there **is** a match. Test the right table's primary key (`p.player_id`), which is never NULL in a real row.

## Works well with

[[EXISTS]], [[LEFT JOIN]].
