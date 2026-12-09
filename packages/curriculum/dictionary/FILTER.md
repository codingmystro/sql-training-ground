---
name: FILTER
group: Aggregate functions
works_in: PostgreSQL only. MySQL uses CASE inside the aggregate.
from: Course Path
tags: [sql, sql-dictionary]
summary: Lets one aggregate look at only some of the rows.
---

## What it does

`COUNT(*) FILTER (WHERE condition)` counts only the rows where the condition is true. It works with any aggregate (`SUM`, `AVG`, …).

## Syntax

```sql
AGG(...) FILTER (WHERE condition)
```

## MySQL vs PostgreSQL

MySQL doesn't have `FILTER`. Put a [[CASE]] inside the aggregate instead. It works in both:

| PostgreSQL | Both |
|---|---|
| `COUNT(*) FILTER (WHERE status = 'completed')` | `SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)` |
| `SUM(amount) FILTER (WHERE status = 'completed')` | `SUM(CASE WHEN status = 'completed' THEN amount END)` |
| `AVG(amount) FILTER (WHERE …)` | `AVG(CASE WHEN … THEN amount END)` (no `ELSE`, so other rows become NULL and are skipped) |

## Examples

<!-- run: pg -->
```sql
SELECT customer,
       COUNT(*) AS orders,
       COUNT(*) FILTER (WHERE status = 'completed') AS completed,
       SUM(amount) FILTER (WHERE status = 'completed') AS completed_amount
FROM orders GROUP BY customer ORDER BY customer
```

<!-- out -->
**PostgreSQL result:**

| customer | orders | completed | completed_amount |
|---|---|---|---|
| Ann | 2 | 2 | 65.50 |
| Bo | 2 | 0 | NULL |
| Cy | 1 | 1 | 12.25 |
| Di | 1 | 1 | 33.00 |

<!-- /out -->

<!-- run -->
```sql
SELECT customer,
       COUNT(*) AS orders,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN status = 'completed' THEN amount END) AS completed_amount
FROM orders GROUP BY customer ORDER BY customer
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | orders | completed | completed_amount |
|---|---|---|---|
| Ann | 2 | 2 | 65.50 |
| Bo | 2 | 0 | NULL |
| Cy | 1 | 1 | 12.25 |
| Di | 1 | 1 | 33.00 |

<!-- /out -->

## Common mistake

Writing `ELSE 0` inside `AVG(CASE …)`. The zeros are averaged in and pull the result down. Leave `ELSE` out so the other rows become NULL and get skipped.
