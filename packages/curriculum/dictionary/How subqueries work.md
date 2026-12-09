---
name: How subqueries work
group: How it works
works_in: MySQL, PostgreSQL
aliases: [Subquery, Nested query, Inner query, Derived table, Correlated subquery]
from: DataCamp Course 4, Course 6
tags: [sql, sql-dictionary]
summary: The big picture of subqueries, step by step. Where you can put them, what they must return, and how a correlated one runs.
---

## The idea in one sentence

A subquery is a whole `SELECT` inside brackets, used as a **piece of a bigger query**. The database works out the inside first (or once per row, see below) and uses the answer in the outside query.

## The four places a subquery can go

What the subquery must give back depends on **where** you put it:

| Where | It must give back | Think of it as |
|---|---|---|
| `WHERE x > (…)` | **one value** | a number or text |
| `WHERE x IN (…)` | **one column**, any number of rows | a list |
| `FROM (…) AS t` | **a whole table** | a temporary table |
| `SELECT …, (…) AS col` | **one value per row** | an extra column |

### 1. One value, in WHERE

Players above the overall average. The inside runs first and gives `78`, then the outside uses it:

<!-- run -->
```sql
SELECT name, pts FROM players
WHERE pts > (SELECT AVG(pts) FROM players)
ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |

<!-- /out -->

### 2. A list, after IN

Orders from customers who are also players in team Red:

<!-- run -->
```sql
SELECT order_id, customer FROM orders
WHERE customer IN (SELECT name FROM players WHERE team = 'Red')
ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | customer |
|---|---|
| 101 | Ann |
| 102 | Ann |
| 103 | Bo |
| 104 | Cy |
| 105 | Bo |

<!-- /out -->

### 3. A table, in FROM

The inside builds a small table (spending per customer), the outside asks questions about it:

<!-- run -->
```sql
SELECT ROUND(AVG(spent), 2) AS avg_spent_per_customer, MAX(spent) AS top_spent
FROM (
  SELECT customer, SUM(amount) AS spent
  FROM orders
  WHERE status = 'completed'
  GROUP BY customer
) AS totals
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| avg_spent_per_customer | top_spent |
|---|---|
| 36.92 | 65.50 |

<!-- /out -->

### 4. One value per row, in SELECT

Each player next to their team's best score:

<!-- run -->
```sql
SELECT p.name, p.team, p.pts,
       (SELECT MAX(p2.pts) FROM players p2 WHERE p2.team = p.team) AS team_best
FROM players p
WHERE p.team IS NOT NULL
ORDER BY p.player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts | team_best |
|---|---|---|---|
| Ann | Red | 90 | 90 |
| Bo | Red | 90 | 90 |
| Cy | Red | 70 | 90 |
| Di | Blue | 80 | 80 |
| Ed | Blue | NULL | 80 |

<!-- /out -->

## Plain vs correlated: how they run

| | Plain (non-correlated) | Correlated |
|---|---|---|
| Uses a column from the outside query? | no | **yes** (like `p.team` above) |
| How often it runs | **once** | **once per outside row** (in your head; the database may optimise) |
| Can you run the inside on its own? | yes | no, it needs the outside row |

The last example is correlated. Read it like this, row by row:

| Outside row | Inside becomes | Answer |
|---|---|---|
| Ann (Red) | `SELECT MAX(pts) … WHERE team = 'Red'` | 90 |
| Di (Blue) | `SELECT MAX(pts) … WHERE team = 'Blue'` | 80 |
| Ed (Blue) | `SELECT MAX(pts) … WHERE team = 'Blue'` | 80 |

A good habit: if the subquery is **plain**, run the inside alone first and look at its answer.

## What happens when the answer is the wrong size

| The subquery returns… | Where one value is expected | After `IN` |
|---|---|---|
| no rows | **NULL** (so `x > NULL` keeps nothing) | an empty list (keeps nothing) |
| two or more rows | **error** | fine |

<!-- run -->
```sql
SELECT name FROM players WHERE pts = (SELECT pts FROM players WHERE team = 'Red')
```

<!-- out -->
**MySQL result:**

Error: `Subquery returns more than 1 row`

**PostgreSQL result:**

Error: `more than one row returned by a subquery used as an expression`

<!-- /out -->

## The NULL traps

- `NOT IN (subquery)` returns **nothing** if the subquery gives even one NULL. See [[IN and NOT IN]]. Use `NOT EXISTS` instead.
- `> ALL (subquery)` has the same problem. Ed's NULL in team Blue makes this return nobody, even though Ann and Bo beat Di's 80:

<!-- run -->
```sql
SELECT name FROM players WHERE pts > ALL (SELECT pts FROM players WHERE team = 'Blue')
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

_(no rows)_

<!-- /out -->

<!-- run -->
```sql
SELECT name FROM players WHERE pts > (SELECT MAX(pts) FROM players WHERE team = 'Blue') ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name |
|---|
| Ann |
| Bo |

<!-- /out -->

`MAX` skips NULLs, so the second version works.

## MySQL vs PostgreSQL

- A subquery in `FROM` **must** have a name (`AS t`) in MySQL, which says *"Every derived table must have its own alias"*. PostgreSQL 16 lets you leave it out, but naming it always works in both.
- Both can run a correlated subquery in `FROM` with `LATERAL` (MySQL 8.0.14 or newer). You rarely need it; a [[CTE (WITH)|CTE]] or a JOIN is usually clearer.

## Subquery, JOIN or CTE?

- **One small value or list** (the average, a list of ids): a subquery is short and clear.
- **"Has a match / has no match"**: [[EXISTS]] / `NOT EXISTS`, or an [[Anti join]].
- **Two or more steps**, or the same result used twice: a CTE reads top to bottom. See [[How CTEs work]].
- **You need columns from both tables in the result**: a JOIN.

They can often give the same answer. Pick the one you can read back tomorrow.

## Where to go next

[[Subqueries]], [[EXISTS]], [[IN and NOT IN]], [[How CTEs work]], [[How SQL runs a query]].
