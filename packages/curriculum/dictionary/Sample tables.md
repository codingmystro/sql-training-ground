---
name: Sample tables
group: Start here
works_in: MySQL, PostgreSQL
tags: [sql, sql-dictionary]
summary: The small tables every example in this dictionary uses.
---

Every example in this dictionary runs on the same few small tables, so you only have to learn the data once.
They are made up on purpose and have nothing to do with the app's problems, so the dictionary never spoils a problem.

Every result you see under an example was produced by running it on real MySQL 8.0 and PostgreSQL 16.

## players

<!-- run -->
```sql
SELECT * FROM players ORDER BY player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| player_id | name | team | pts | joined_on |
|---|---|---|---|---|
| 1 | Ann | Red | 90 | 2024-01-15 |
| 2 | Bo | Red | 90 | 2024-02-03 |
| 3 | Cy | Red | 70 | 2024-02-20 |
| 4 | Di | Blue | 80 | 2024-03-01 |
| 5 | Ed | Blue | NULL | 2024-03-15 |
| 6 | Flo | NULL | 60 | 2024-03-31 |

<!-- /out -->


Watch for: Ann and Bo **tie** on 90 points, Ed has **no points** (NULL), Flo has **no team** (NULL).

## teams

<!-- run -->
```sql
SELECT * FROM teams ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team | city |
|---|---|
| Blue | Hue |
| Green | Da Nang |
| Red | Hanoi |

<!-- /out -->


Watch for: team Green has **no players**.

## orders

<!-- run -->
```sql
SELECT * FROM orders ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | customer | amount | status | ordered_at |
|---|---|---|---|---|
| 101 | Ann | 25.50 | completed | 2024-01-05 09:15:00 |
| 102 | Ann | 40.00 | completed | 2024-01-20 18:30:00 |
| 103 | Bo | NULL | cancelled | 2024-01-21 11:00:00 |
| 104 | Cy | 12.25 | completed | 2024-02-02 08:05:00 |
| 105 | Bo | 60.00 | pending | 2024-02-14 20:45:00 |
| 106 | Di | 33.00 | completed | 2024-02-29 23:59:59 |

<!-- /out -->


Watch for: order 103 has **no amount** (NULL), and order 106 is on **29 Feb 2024** at one second before midnight.

## staff

<!-- run -->
```sql
SELECT * FROM staff ORDER BY staff_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| staff_id | name | manager_id |
|---|---|---|
| 1 | Mai | NULL |
| 2 | Nam | 1 |
| 3 | Lan | 1 |
| 4 | Hoa | 2 |
| 5 | Tuan | 4 |

<!-- /out -->


`manager_id` points at another row of the same table. Mai is the boss (no manager).
Nam and Lan report to Mai, Hoa reports to Nam, and Tuan reports to Hoa.

## daily_sales

<!-- run -->
```sql
SELECT * FROM daily_sales ORDER BY sale_date
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| sale_date | amount |
|---|---|
| 2024-03-01 | 100 |
| 2024-03-02 | 120 |
| 2024-03-03 | 90 |
| 2024-03-05 | 150 |
| 2024-03-06 | 130 |

<!-- /out -->


Watch for: **4 March is missing** (no sales that day).

## contacts

<!-- run -->
```sql
SELECT * FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| contact_id | full_name | email | phone |
|---|---|---|---|
| 1 | `'  ann SMITH '` | Ann.Smith@Mail.com | 090-123-4567 |
| 2 | Bo Tran | bo.tran@mail.com | NULL |
| 3 | cy nguyen-le | cy@work.org | 091 222 3333 |

<!-- /out -->


Watch for: contact 1 has **extra spaces** and mixed upper/lower case. Contact 2 has no phone.

## products

`attrs` holds JSON (MySQL type `JSON`, PostgreSQL type `JSONB`). Both databases may reorder the keys inside a JSON value when they store it (here they happen to agree), so never rely on key order.

<!-- run -->
```sql
SELECT * FROM products ORDER BY product_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| product_id | name | attrs |
|---|---|---|
| 1 | Pen | {"color": "blue", "price": 1.5} |
| 2 | Mug | {"tags": ["kitchen", "gift"], "color": "white"} |
| 3 | Cap | {"price": 7} |

<!-- /out -->

