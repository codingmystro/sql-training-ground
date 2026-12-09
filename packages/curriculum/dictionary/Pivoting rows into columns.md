---
name: Pivoting rows into columns
group: Aggregate functions
works_in: MySQL, PostgreSQL (CASE method). CROSSTAB is PostgreSQL only, with an extension.
aliases: [Pivot, CROSSTAB, Conditional aggregation]
from: DataCamp Course 5, Course Path
tags: [sql, sql-dictionary]
summary: Turn values in a column into their own columns.
---

## What it does

"Pivoting" turns rows like `(Ann, completed, 65.50)` into one row per customer with a **column per status**.

## How it behaves

The method that works everywhere: [[GROUP BY]] the row label, and make one column per value with an aggregate around a [[CASE]]:

```sql
SUM(CASE WHEN status = 'completed' THEN amount END) AS completed
```

You must know the column values in advance and write one line for each.

## Examples

<!-- run -->
```sql
SELECT customer,
       SUM(CASE WHEN status = 'completed' THEN amount END) AS completed,
       SUM(CASE WHEN status = 'pending'   THEN amount END) AS pending,
       COUNT(CASE WHEN status = 'cancelled' THEN 1 END)    AS cancelled_count
FROM orders
GROUP BY customer
ORDER BY customer
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | completed | pending | cancelled_count |
|---|---|---|---|
| Ann | 65.50 | NULL | 0 |
| Bo | NULL | 60.00 | 1 |
| Cy | 12.25 | NULL | 0 |
| Di | 33.00 | NULL | 0 |

<!-- /out -->

Empty cells are NULL. Use `COALESCE(SUM(…), 0)` to show 0 instead.

## MySQL vs PostgreSQL

- PostgreSQL also has `CROSSTAB` from the `tablefunc` extension (`CREATE EXTENSION tablefunc;`), which DataCamp shows. It's more fiddly and isn't switched on in the app's problems. The `CASE` method is simpler and works in both.
- In PostgreSQL you can write the same thing with [[FILTER]]: `SUM(amount) FILTER (WHERE status = 'completed')`.

## Works well with

[[CASE]], [[COALESCE]], [[FILTER]].
