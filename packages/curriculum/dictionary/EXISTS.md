---
name: EXISTS
group: Filtering
works_in: MySQL, PostgreSQL
from: DataCamp Course 4, Course 9
tags: [sql, sql-dictionary]
summary: True when a subquery returns at least one row.
---

## What it does

`EXISTS (subquery)` is true if the subquery finds **at least one row**. `NOT EXISTS` is true if it finds **none**.
It doesn't care what the subquery selects, so people write `SELECT 1`.

## Syntax

```sql
SELECT …
FROM a
WHERE EXISTS (SELECT 1 FROM b WHERE b.key = a.key)
```

## How it behaves

- The subquery usually refers to the outer row (`b.key = a.key`). This is called a **correlated** subquery: it runs "for each outer row".
- It stops as soon as one match is found, and never creates duplicates. A JOIN can.
- **No NULL trap**, unlike [[IN and NOT IN|NOT IN]].

## Examples

Customers with at least one completed order, each listed once even though Ann has two:

<!-- run -->
```sql
SELECT DISTINCT o.customer FROM orders o
WHERE EXISTS (
  SELECT 1 FROM orders o2
  WHERE o2.customer = o.customer AND o2.status = 'completed'
)
ORDER BY o.customer
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer |
|---|
| Ann |
| Cy |
| Di |

<!-- /out -->

Teams with no players (Flo's NULL team doesn't break it):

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

## Works well with

[[Anti join]] (NOT EXISTS is one way to write it), and semi joins ("keep rows that have a match").

## Common mistake

Forgetting the link to the outer row. `WHERE EXISTS (SELECT 1 FROM players WHERE pts > 80)` is true for **every** row, because it doesn't depend on the outer row at all.
