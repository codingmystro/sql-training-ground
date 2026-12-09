---
name: Self join
group: Joins
works_in: MySQL, PostgreSQL
from: DataCamp Course 3
tags: [sql, sql-dictionary]
summary: Joining a table to itself, with two different aliases.
---

## What it does

A self join is any join where both sides are the **same table**. You give it two aliases so SQL can tell the copies apart.

## When to use it

- A row that points to another row of the same table (employee → manager).
- Comparing rows of the same table (each day with the day before, pairs of players).

## Examples

Each staff member with their manager's name:

<!-- run -->
```sql
SELECT e.name AS employee, m.name AS manager
FROM staff e
LEFT JOIN staff m ON m.staff_id = e.manager_id
ORDER BY e.staff_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| employee | manager |
|---|---|
| Mai | NULL |
| Nam | Mai |
| Lan | Mai |
| Hoa | Nam |
| Tuan | Hoa |

<!-- /out -->

`LEFT` keeps Mai, who has no manager.

`INTERVAL '1' DAY` is written the same way in both databases. See [[INTERVAL and date math]].

Each sales day next to the **calendar** day before (4 March is missing, so 5 March has no partner):

<!-- run -->
```sql
SELECT d.sale_date, d.amount, prev.amount AS amount_day_before
FROM daily_sales d
LEFT JOIN daily_sales prev ON prev.sale_date = d.sale_date - INTERVAL '1' DAY
ORDER BY d.sale_date
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount | amount_day_before |
|---|---|---|
| 2024-03-01 | 100 | NULL |
| 2024-03-02 | 120 | 100 |
| 2024-03-03 | 90 | 120 |
| 2024-03-05 | 150 | NULL |
| 2024-03-06 | 130 | 150 |

<!-- /out -->

## Works well with

[[LAG and LEAD]] compare with the previous **row**. A self join on `date - 1 day` compares with the previous **calendar day**. Pick the one the question asks for.
[[Recursive CTE]] when you need the whole chain (manager's manager's manager…).
