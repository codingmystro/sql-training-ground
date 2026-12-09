---
name: Regular expressions
group: Text
works_in: MySQL, PostgreSQL (different syntax)
aliases: [REGEXP_LIKE, REGEXP, "~", "~*", REGEXP_REPLACE, SIMILAR TO]
from: Course Path
tags: [sql, sql-dictionary]
summary: Powerful text patterns, for when LIKE isn't enough.
---

## What it does

A regular expression (regex) describes a text pattern. Some building blocks:

| Pattern | Means |
|---|---|
| `^` / `$` | start / end of the text |
| `.` | any one character |
| `[a-z]`, `[0-9]` | one character from a set |
| `[^0-9]` | one character **not** in the set |
| `+`, `*`, `?` | one or more, zero or more, zero or one |
| `{3}` | exactly 3 times |
| `\.` | a real dot |

## Syntax

| | MySQL | PostgreSQL |
|---|---|---|
| matches | `REGEXP_LIKE(s, 'pattern')` or `s REGEXP 'pattern'` | `s ~ 'pattern'` |
| matches, ignore case | `REGEXP_LIKE(s, 'pattern', 'i')` | `s ~* 'pattern'` |
| replace | `REGEXP_REPLACE(s, 'pattern', 'new')` | `REGEXP_REPLACE(s, 'pattern', 'new', 'g')` |

## MySQL vs PostgreSQL

- **Case:** like `LIKE`, MySQL usually ignores case; PostgreSQL's `~` doesn't. Say what you want explicitly: `'c'` (care about case) or `'i'` (ignore) in MySQL, `~` or `~*` in PostgreSQL.
- **Replace all:** PostgreSQL's `REGEXP_REPLACE` only replaces the **first** match unless you add `'g'`. MySQL replaces all.

## Examples

Emails shaped like `something@something.something`, lower case only:

<!-- run: mysql -->
```sql
SELECT email, REGEXP_LIKE(email, '^[a-z.]+@[a-z]+\\.[a-z]+$', 'c') AS valid
FROM contacts ORDER BY contact_id
```

<!-- out -->
**MySQL result:**

| email | valid |
|---|---|
| Ann.Smith@Mail.com | 0 |
| bo.tran@mail.com | 1 |
| cy@work.org | 1 |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT email, email ~ '^[a-z.]+@[a-z]+\.[a-z]+$' AS valid
FROM contacts ORDER BY contact_id
```

<!-- out -->
**PostgreSQL result:**

| email | valid |
|---|---|
| Ann.Smith@Mail.com | f |
| bo.tran@mail.com | t |
| cy@work.org | t |

<!-- /out -->

In MySQL the backslash must be written twice (`\\.`) inside the text. PostgreSQL takes it once.

Keep only the digits of a phone number:

<!-- run: pg -->
```sql
SELECT phone, REGEXP_REPLACE(phone, '[^0-9]', '', 'g') AS digits, REGEXP_REPLACE(phone, '[^0-9]', '') AS first_only
FROM contacts WHERE phone IS NOT NULL ORDER BY contact_id
```

<!-- out -->
**PostgreSQL result:**

| phone | digits | first_only |
|---|---|---|
| 090-123-4567 | 0901234567 | 090123-4567 |
| 091 222 3333 | 0912223333 | 091222 3333 |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT phone, REGEXP_REPLACE(phone, '[^0-9]', '') AS digits
FROM contacts WHERE phone IS NOT NULL ORDER BY contact_id
```

<!-- out -->
**MySQL result:**

| phone | digits |
|---|---|
| 090-123-4567 | 0901234567 |
| 091 222 3333 | 0912223333 |

<!-- /out -->

## Works well with

[[LIKE and ILIKE]] for simple patterns, [[REPLACE]] for fixed text.
