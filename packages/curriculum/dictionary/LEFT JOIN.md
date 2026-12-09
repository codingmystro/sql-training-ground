---
name: LEFT JOIN
group: Joins
works_in: MySQL, PostgreSQL
aliases: [RIGHT JOIN, LEFT OUTER JOIN]
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Keeps every row from the left table, with NULLs where there's no match.
---

## What it does

Like [[INNER JOIN]], but **every row of the left table stays**. When there is no match, the right table's columns are filled with NULL.

`RIGHT JOIN` is the mirror image (keeps every row of the right table). Most people just swap the tables and use `LEFT JOIN`.

## Syntax

```sql
SELECT …
FROM left_table l
LEFT JOIN right_table r ON r.key = l.key
```

## How it behaves

The **`ON` vs `WHERE` rule** matters a lot here:

- A condition in `ON` decides **which right rows match**. Left rows are still kept.
- A condition on the right table in `WHERE` runs **after** the join and throws away the NULL rows, which turns your LEFT JOIN back into an INNER JOIN.

## Examples

Every team with its number of players, including Green with 0:

<!-- run -->
```sql
SELECT t.team, COUNT(p.player_id) AS players
FROM teams t
LEFT JOIN players p ON p.team = t.team
GROUP BY t.team
ORDER BY t.team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | players |
|---|---|
| Blue | 2 |
| Green | 0 |
| Red | 3 |

<!-- /out -->

`COUNT(p.player_id)` gives 0 for Green, because it skips NULLs. `COUNT(*)` would wrongly give 1.

The `ON` vs `WHERE` trap. We want every team and its players with more than 85 points:

<!-- run -->
```sql
SELECT t.team, p.name
FROM teams t
LEFT JOIN players p ON p.team = t.team AND p.pts > 85
ORDER BY t.team, p.name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | name |
|---|---|
| Blue | NULL |
| Green | NULL |
| Red | Ann |
| Red | Bo |

<!-- /out -->

<!-- run -->
```sql
SELECT t.team, p.name
FROM teams t
LEFT JOIN players p ON p.team = t.team
WHERE p.pts > 85
ORDER BY t.team, p.name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | name |
|---|---|
| Red | Ann |
| Red | Bo |

<!-- /out -->

The second one lost Blue and Green: `WHERE` threw away their NULL rows.

## Works well with

- [[COALESCE]] to show 0 instead of NULL: `COALESCE(SUM(o.amount), 0)`.
- [[Anti join]]: `LEFT JOIN … WHERE r.key IS NULL` finds rows with no match.
