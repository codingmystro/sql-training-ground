---
name: FULL JOIN
group: Joins
works_in: PostgreSQL only. MySQL needs LEFT JOIN + UNION.
aliases: [FULL OUTER JOIN]
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Keeps all rows from both tables, matched where possible.
---

## What it does

Keeps **every row from both sides**. Matching rows are glued together, and the missing side is filled with NULL.

## MySQL vs PostgreSQL

MySQL has no `FULL JOIN`. Build it from a LEFT JOIN, plus the right-side rows that had no match:

```sql
SELECT … FROM a LEFT JOIN b ON …
UNION ALL
SELECT … FROM a RIGHT JOIN b ON … WHERE a.key IS NULL
```

## Examples

Flo has no team, and Green has no players. Both stay:

<!-- run: pg -->
```sql
SELECT p.name, t.team, t.city
FROM players p
FULL JOIN teams t ON t.team = p.team
ORDER BY t.team, p.name
```

<!-- out -->
**PostgreSQL result:**

| name | team | city |
|---|---|---|
| Di | Blue | Hue |
| Ed | Blue | Hue |
| NULL | Green | Da Nang |
| Ann | Red | Hanoi |
| Bo | Red | Hanoi |
| Cy | Red | Hanoi |
| Flo | NULL | NULL |

<!-- /out -->

The MySQL version (it also works in PostgreSQL):

<!-- run -->
```sql
SELECT p.name, t.team, t.city
FROM players p LEFT JOIN teams t ON t.team = p.team
UNION ALL
SELECT p.name, t.team, t.city
FROM players p RIGHT JOIN teams t ON t.team = p.team
WHERE p.player_id IS NULL
ORDER BY team, name
```

<!-- out -->
**MySQL result:**

| name | team | city |
|---|---|---|
| Flo | NULL | NULL |
| Di | Blue | Hue |
| Ed | Blue | Hue |
| NULL | Green | Da Nang |
| Ann | Red | Hanoi |
| Bo | Red | Hanoi |
| Cy | Red | Hanoi |

**PostgreSQL result:**

| name | team | city |
|---|---|---|
| Di | Blue | Hue |
| Ed | Blue | Hue |
| NULL | Green | Da Nang |
| Ann | Red | Hanoi |
| Bo | Red | Hanoi |
| Cy | Red | Hanoi |
| Flo | NULL | NULL |

<!-- /out -->

## Works well with

[[COALESCE]] to merge the key columns from both sides: `COALESCE(a.key, b.key)`. [[UNION and UNION ALL]].
