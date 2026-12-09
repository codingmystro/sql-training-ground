---
name: INNER JOIN
group: Joins
works_in: MySQL, PostgreSQL
aliases: [JOIN]
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Keeps only the rows that have a match in both tables.
---

## What it does

Glues rows from two tables together where the `ON` condition is true. Rows **without a match on the other side are dropped**. Plain `JOIN` means `INNER JOIN`.

## Syntax

```sql
SELECT p.name, t.city
FROM players p
INNER JOIN teams t ON t.team = p.team
```

`p` and `t` are short names (aliases) for the tables.

## How it behaves

- **One row on the left can match many rows on the right.** You then get one result row per match. This is how rows get "multiplied".
- `NULL = NULL` is not true, so rows with NULL in the join column never match.
- `USING (team)` is a short form of `ON a.team = b.team` when both columns have the same name.

## Examples

Flo (team NULL) and team Green (no players) both disappear:

<!-- run -->
```sql
SELECT p.name, p.team, t.city
FROM players p
JOIN teams t ON t.team = p.team
ORDER BY p.player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | city |
|---|---|---|
| Ann | Red | Hanoi |
| Bo | Red | Hanoi |
| Cy | Red | Hanoi |
| Di | Blue | Hue |
| Ed | Blue | Hue |

<!-- /out -->

## Common mistake

**Fan-out.** Joining a table where the key repeats, then using [[SUM]], counts the same value several times.
Example: joining `players` to `orders` on name, then `SUM(pts)`, would add Ann's 90 points once **per order** she has.
Aggregate first in a [[CTE (WITH)|CTE]], then join.

## Works well with

[[LEFT JOIN]] when you must keep unmatched rows, [[Self join]] for a table that points to itself.
