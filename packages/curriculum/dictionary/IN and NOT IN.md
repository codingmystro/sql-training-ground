---
name: IN and NOT IN
group: Filtering
works_in: MySQL, PostgreSQL
from: DataCamp Course 2, Course 4
tags: [sql, sql-dictionary]
summary: Checks if a value is in a list. NOT IN breaks when the list holds a NULL.
---

## What it does

- `x IN (a, b, c)` is a short way to write `x = a OR x = b OR x = c`.
- `x NOT IN (a, b, c)` means `x <> a AND x <> b AND x <> c`.
- The list can be a [[Subqueries|subquery]]: `x IN (SELECT …)`.

## NULLs and edge cases

This is the most famous SQL trap. If the list contains a NULL:

- `IN` still works for values that are found.
- `NOT IN` returns **no rows at all**, because `x <> NULL` is unknown, and `AND unknown` can never become true (see [[AND, OR and NOT]]).

## Works well with

[[EXISTS]] and `NOT EXISTS`, which don't have the NULL problem. Prefer `NOT EXISTS` whenever the subquery column can be NULL.

## Examples

Which teams have players? Team Green has none:

<!-- run -->
```sql
SELECT team FROM teams WHERE team IN (SELECT team FROM players) ORDER BY team
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team |
|---|
| Blue |
| Red |

<!-- /out -->

Which teams have **no** players? We expect Green, but Flo's NULL team is in the list, so we get nothing:

<!-- run -->
```sql
SELECT team FROM teams WHERE team NOT IN (SELECT team FROM players)
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

_(no rows)_

<!-- /out -->

Two fixes. Remove the NULLs from the list, or use `NOT EXISTS`:

<!-- run -->
```sql
SELECT team FROM teams WHERE team NOT IN (SELECT team FROM players WHERE team IS NOT NULL)
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| team |
|---|
| Green |

<!-- /out -->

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

## Common mistake

Using `NOT IN (SELECT …)` on a column that can be NULL. It gives a wrong answer silently: no error, just missing rows.
