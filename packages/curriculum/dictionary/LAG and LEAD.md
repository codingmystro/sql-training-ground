---
name: LAG and LEAD
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
aliases: [LAG, LEAD]
from: DataCamp Course 5
tags: [sql, sql-dictionary]
summary: Look at the value from the previous row (LAG) or the next row (LEAD).
---

## What it does

- `LAG(col)` gives the value of `col` from the **previous** row.
- `LEAD(col)` gives it from the **next** row.

"Previous" and "next" follow the `ORDER BY` inside `OVER`.

## Syntax

```sql
LAG(col, steps, default) OVER (PARTITION BY … ORDER BY …)
```

`steps` is how far back to look (default 1). `default` is used when there is no such row (default NULL).

## Examples

Change from the previous sales day:

<!-- run -->
```sql
SELECT sale_date, amount,
       LAG(amount) OVER (ORDER BY sale_date) AS prev_amount,
       amount - LAG(amount) OVER (ORDER BY sale_date) AS diff,
       LEAD(sale_date) OVER (ORDER BY sale_date) AS next_sale_date
FROM daily_sales
ORDER BY sale_date
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount | prev_amount | diff | next_sale_date |
|---|---|---|---|---|
| 2024-03-01 | 100 | NULL | NULL | 2024-03-02 |
| 2024-03-02 | 120 | 100 | 20 | 2024-03-03 |
| 2024-03-03 | 90 | 120 | -30 | 2024-03-05 |
| 2024-03-05 | 150 | 90 | 60 | 2024-03-06 |
| 2024-03-06 | 130 | 150 | -20 | NULL |

<!-- /out -->

Notice 5 March is compared with **3 March**: LAG looks at the previous **row**, and there's no row for 4 March. If the question means "the calendar day before", use a [[Self join]] on the date instead.

Gap since the customer's previous order, per customer:

<!-- run -->
```sql
SELECT customer, order_id, ordered_at,
       LAG(ordered_at) OVER (PARTITION BY customer ORDER BY ordered_at) AS prev_order_at
FROM orders
ORDER BY customer, ordered_at
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | order_id | ordered_at | prev_order_at |
|---|---|---|---|
| Ann | 101 | 2024-01-05 09:15:00 | NULL |
| Ann | 102 | 2024-01-20 18:30:00 | 2024-01-05 09:15:00 |
| Bo | 103 | 2024-01-21 11:00:00 | NULL |
| Bo | 105 | 2024-02-14 20:45:00 | 2024-01-21 11:00:00 |
| Cy | 104 | 2024-02-02 08:05:00 | NULL |
| Di | 106 | 2024-02-29 23:59:59 | NULL |

<!-- /out -->

## NULLs and edge cases

The first row of each group has no previous row, so `LAG` gives NULL (or your `default`).

## Works well with

[[Date differences]] to measure time between rows, [[CASE]] to flag rises and falls.
