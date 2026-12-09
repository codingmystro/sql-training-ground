---
name: LIKE and ILIKE
group: Filtering
works_in: LIKE in MySQL, PostgreSQL. ILIKE is PostgreSQL only.
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Simple text pattern matching with % and _.
---

## What it does

Checks if text matches a pattern.

| Symbol | Means | Example | Matches |
|---|---|---|---|
| `%` | any number of characters (even none) | `'B%'` | Bo, Bob, B |
| `_` | exactly one character | `'_o'` | Bo, Jo (not Bob) |

## Syntax

```sql
WHERE col LIKE 'pattern'
WHERE col NOT LIKE 'pattern'
WHERE col ILIKE 'pattern'   -- PostgreSQL: ignores upper/lower case
```

## MySQL vs PostgreSQL

**Upper/lower case is the big difference.**

- MySQL's `LIKE` usually **ignores case** (because of the default text collation).
- PostgreSQL's `LIKE` **cares about case**. Use `ILIKE`, or `LOWER(col) LIKE 'pattern'`.
- MySQL has no `ILIKE`.

`LOWER(col) LIKE '…'` behaves the same in both, so it's the safe choice.

## NULLs and edge cases

- A NULL value never matches, and never "not matches" either.
- To search for a real `%` or `_`, put a backslash before it: `'50\%'`.

## Examples

<!-- run -->
```sql
SELECT email FROM contacts WHERE email LIKE 'ann%'
```

<!-- out -->
**MySQL result:**

| email |
|---|
| Ann.Smith@Mail.com |

**PostgreSQL result:**

_(no rows)_

<!-- /out -->

<!-- run -->
```sql
SELECT email FROM contacts WHERE LOWER(email) LIKE 'ann%'
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| email |
|---|
| Ann.Smith@Mail.com |

<!-- /out -->

## Works well with

[[Regular expressions]] when `%` and `_` are not enough.
