---
name: How CTEs work
group: How it works
works_in: MySQL 8.0+, PostgreSQL
aliases: [CTE, CTEs, WITH clause, Common table expressions]
from: DataCamp Course 4
tags: [sql, sql-dictionary]
summary: The big picture of CTEs (WITH), including recursive ones, step by step.
---

## The idea in one sentence

A CTE gives a query result a **name**, so the rest of your query can use it like a table. It lets you write a hard query as **small steps, top to bottom**, instead of nesting subqueries inside each other.

## How it reads

```sql
WITH step1 AS (          -- 1. make a small table called step1
  SELECT …
),
step2 AS (               -- 2. make step2, which can use step1
  SELECT … FROM step1
)
SELECT … FROM step2;     -- 3. the main query uses them
```

Rules:

- Each CTE can use the CTEs written **above** it, but not below.
- The main query can use **any** of them, as many times as it likes.
- A CTE only lives for **this one query**. The next query can't see it.
- CTEs are separated by **commas**, and there is **no comma** before the main `SELECT`.

## A query built in steps

"Who are the top 2 customers by money spent on completed orders?" Each step does one job:

<!-- run -->
```sql
WITH completed AS (            -- step 1: only completed orders
  SELECT customer, amount
  FROM orders
  WHERE status = 'completed'
),
totals AS (                    -- step 2: one row per customer
  SELECT customer, SUM(amount) AS spent
  FROM completed
  GROUP BY customer
),
ranked AS (                    -- step 3: rank them
  SELECT customer, spent, RANK() OVER (ORDER BY spent DESC) AS rnk
  FROM totals
)
SELECT customer, spent         -- main query: keep the top 2
FROM ranked
WHERE rnk <= 2
ORDER BY rnk
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | spent |
|---|---|
| Ann | 65.50 |
| Di | 33.00 |

<!-- /out -->

A good habit: run each step on its own first (`SELECT * FROM completed`), check it, then add the next step.

## Using one CTE twice

Compare each customer's spending with the average customer. `totals` is written once and used twice:

<!-- run -->
```sql
WITH totals AS (
  SELECT customer, SUM(amount) AS spent
  FROM orders
  WHERE status = 'completed'
  GROUP BY customer
)
SELECT t.customer, t.spent,
       ROUND(t.spent - (SELECT AVG(spent) FROM totals), 2) AS vs_average
FROM totals t
ORDER BY t.spent DESC
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| customer | spent | vs_average |
|---|---|---|
| Ann | 65.50 | 28.58 |
| Di | 33.00 | -3.92 |
| Cy | 12.25 | -24.67 |

<!-- /out -->

## CTE, subquery or temporary table?

| | CTE | [[Subqueries\|Subquery]] | Temporary table |
|---|---|---|---|
| Has a name | yes | only in `FROM` | yes |
| Reusable in the same query | yes | no, you repeat it | yes |
| Lives after the query | no | no | yes, until you disconnect |
| Easy to read | best | gets hard when nested | fine |

They give the **same results**. Pick a CTE when there is more than one step.

## How a recursive CTE runs, round by round

A **recursive** CTE refers to itself. It builds its result in rounds (see [[Recursive CTE]] for more examples):

```sql
WITH RECURSIVE chain AS (
  SELECT …                    -- start: the first rows
  UNION ALL
  SELECT … FROM chain …       -- repeat: new rows built from the LAST round only
)
SELECT * FROM chain;
```

Here it is on the staff table, starting from Nam and following "who reports to the people found last round":

<!-- run -->
```sql
WITH RECURSIVE below_nam AS (
  SELECT staff_id, name, 0 AS round_no
  FROM staff WHERE name = 'Nam'
  UNION ALL
  SELECT s.staff_id, s.name, b.round_no + 1
  FROM staff s
  JOIN below_nam b ON s.manager_id = b.staff_id
)
SELECT round_no, name FROM below_nam ORDER BY round_no
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| round_no | name |
|---|---|
| 0 | Nam |
| 1 | Hoa |
| 2 | Tuan |

<!-- /out -->

| Round | Looks for people who report to… | Finds |
|---|---|---|
| 0 (start) | — | Nam |
| 1 | Nam | Hoa |
| 2 | Hoa | Tuan |
| 3 | Tuan | nobody → **stop** |

It stops by itself when a round finds no new rows. If it never would, add a limit like `WHERE round_no < 10`.

Counting from 1 to 5 works the same way, and is how you make number or date lists in MySQL:

<!-- run -->
```sql
WITH RECURSIVE nums AS (
  SELECT 1 AS n
  UNION ALL
  SELECT n + 1 FROM nums WHERE n < 5
)
SELECT n FROM nums
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| n |
|---|
| 1 |
| 2 |
| 3 |
| 4 |
| 5 |

<!-- /out -->

## MySQL vs PostgreSQL

- MySQL only has CTEs since **8.0**.
- If **any** CTE in the list is recursive, write `WITH RECURSIVE` once at the top. Both databases need the word.
- MySQL stops a recursive CTE after 1000 rounds with an error. PostgreSQL keeps going.
- In a recursive CTE, PostgreSQL wants every round to have exactly the same column types; MySQL takes text width from the starting rows. See [[Recursive CTE]].
- PostgreSQL lets you say `AS MATERIALIZED (…)` or `AS NOT MATERIALIZED (…)` to control whether the CTE is worked out once and stored. MySQL decides by itself. The results are the same either way.

## Common mistakes

- **A comma before the main `SELECT`.**
- **Naming a CTE like a real table.** Inside the query, the CTE wins and hides the table:

<!-- run -->
```sql
WITH players AS (SELECT 'not the real table' AS name)
SELECT name FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name |
|---|
| not the real table |

<!-- /out -->

- **Expecting the CTE to exist in the next query.** It's gone as soon as the query ends.

## Where to go next

[[CTE (WITH)]], [[Recursive CTE]], [[Subqueries]], [[How window functions work]].
