---
name: CROSS JOIN
group: Joins
works_in: MySQL, PostgreSQL
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Every row of one table paired with every row of the other.
---

## What it does

Pairs **every** row of the left table with **every** row of the right table. No `ON`. 3 rows × 4 rows = 12 rows.

## When to use it

- To build "every combination", like every team × every month, and then [[LEFT JOIN]] the real data onto it so missing combinations show up as 0.
- To attach a one-row result (like a grand total) to every row.

## Examples

Every team paired with every status:

<!-- run -->
```sql
SELECT t.team, s.status
FROM teams t
CROSS JOIN (SELECT DISTINCT status FROM orders) s
ORDER BY t.team, s.status
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | status |
|---|---|
| Blue | cancelled |
| Blue | completed |
| Blue | pending |
| Green | cancelled |
| Green | completed |
| Green | pending |
| Red | cancelled |
| Red | completed |
| Red | pending |

<!-- /out -->

Attach the overall average to each player:

<!-- run -->
```sql
SELECT p.name, p.pts, ROUND(a.avg_pts, 1) AS avg_pts
FROM players p
CROSS JOIN (SELECT AVG(pts) AS avg_pts FROM players) a
ORDER BY p.player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | avg_pts |
|---|---|---|
| Ann | 90 | 78.0 |
| Bo | 90 | 78.0 |
| Cy | 70 | 78.0 |
| Di | 80 | 78.0 |
| Ed | NULL | 78.0 |
| Flo | 60 | 78.0 |

<!-- /out -->

## Common mistake

Getting a CROSS JOIN by accident: forgetting the `ON`, or writing `FROM a, b` with no `WHERE` link. The result explodes in size.
