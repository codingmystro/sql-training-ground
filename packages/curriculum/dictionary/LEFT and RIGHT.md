---
name: LEFT and RIGHT
group: Text
works_in: MySQL, PostgreSQL
aliases: [LEFT, RIGHT]
from: DataCamp Course 6, Course Path
tags: [sql, sql-dictionary]
summary: The first or last N characters of a text.
---

## What it does

- `LEFT(s, n)`: the first `n` characters.
- `RIGHT(s, n)`: the last `n` characters.

## Examples

<!-- run -->
```sql
SELECT email, LEFT(email, 3) AS first3, RIGHT(email, 3) AS last3
FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| email | first3 | last3 |
|---|---|---|
| Ann.Smith@Mail.com | Ann | com |
| bo.tran@mail.com | bo. | com |
| cy@work.org | cy@ | org |

<!-- /out -->

## MySQL vs PostgreSQL

PostgreSQL also accepts a **negative** `n`: `LEFT(s, -2)` means "everything except the last 2". In MySQL a negative `n` just gives an empty text.

<!-- run -->
```sql
SELECT LEFT('2024-03', -3) AS left_negative
```

<!-- out -->
**MySQL result:**

| left_negative |
|---|
| `''` |

**PostgreSQL result:**

| left_negative |
|---|
| 2024 |

<!-- /out -->

## Works well with

[[POSITION, STRPOS and LOCATE]] to cut at a character you search for. [[SUBSTRING]] to take from the middle.
