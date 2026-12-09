---
name: POSITION, STRPOS and LOCATE
group: Text
works_in: POSITION in MySQL and PostgreSQL. STRPOS is PostgreSQL only, LOCATE and INSTR are MySQL only.
aliases: [POSITION, STRPOS, LOCATE, INSTR]
from: DataCamp Course 6, Course Path
tags: [sql, sql-dictionary]
summary: Where a piece of text first appears. 0 means "not found".
---

## What it does

Finds where a smaller text first appears inside a bigger one, counting from 1. If it isn't there, the answer is **0**.

## Syntax

```sql
POSITION('@' IN email)     -- both
STRPOS(email, '@')         -- PostgreSQL
LOCATE('@', email)         -- MySQL (note: the search text comes first)
INSTR(email, '@')          -- MySQL (big text first, like STRPOS)
```

## Examples

<!-- run -->
```sql
SELECT email, POSITION('@' IN email) AS at_pos, POSITION('.' IN email) AS first_dot, POSITION('#' IN email) AS not_found
FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| email | at_pos | first_dot | not_found |
|---|---|---|---|
| Ann.Smith@Mail.com | 10 | 4 | 0 |
| bo.tran@mail.com | 8 | 3 | 0 |
| cy@work.org | 3 | 8 | 0 |

<!-- /out -->

## MySQL vs PostgreSQL

Case again: MySQL's search usually ignores upper/lower case, PostgreSQL's doesn't.

<!-- run -->
```sql
SELECT POSITION('mail' IN 'Ann.Smith@Mail.com') AS pos
```

<!-- out -->
**MySQL result:**

| pos |
|---|
| 11 |

**PostgreSQL result:**

| pos |
|---|
| 0 |

<!-- /out -->

`LOCATE` in MySQL also takes a third input, where to start looking: `LOCATE('.', email, 5)`. That's how you find the second dot.

## Works well with

[[SUBSTRING]], [[LEFT and RIGHT]], [[CASE]] (`CASE WHEN POSITION('@' IN email) = 0 THEN 'invalid' END`).
