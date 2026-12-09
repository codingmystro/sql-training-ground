---
name: SUBSTRING
group: Text
works_in: MySQL, PostgreSQL
aliases: [SUBSTR, SUBSTRING_INDEX]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Take a piece out of the middle of a text.
---

## What it does

`SUBSTRING(s, start, length)` takes `length` characters starting at position `start`. **Positions start at 1**, not 0.

## Syntax

```sql
SUBSTRING(s, start, length)
SUBSTRING(s FROM start FOR length)   -- same thing, standard form
SUBSTR(s, start, length)             -- same thing, short name
```

Leave out `length` to take everything to the end.

## Examples

<!-- run -->
```sql
SELECT phone, SUBSTRING(phone, 1, 3) AS prefix, SUBSTRING(phone, 5) AS rest
FROM contacts WHERE phone IS NOT NULL ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| phone | prefix | rest |
|---|---|---|
| 090-123-4567 | 090 | 123-4567 |
| 091 222 3333 | 091 | 222 3333 |

<!-- /out -->

Everything before the `@` in an email (with [[POSITION, STRPOS and LOCATE|POSITION]]):

<!-- run -->
```sql
SELECT email, SUBSTRING(email, 1, POSITION('@' IN email) - 1) AS user_name
FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| email | user_name |
|---|---|
| Ann.Smith@Mail.com | Ann.Smith |
| bo.tran@mail.com | bo.tran |
| cy@work.org | cy |

<!-- /out -->

## MySQL vs PostgreSQL

- MySQL allows a **negative start**, counting from the end: `SUBSTRING('abcdef', -2)` → `ef`. PostgreSQL doesn't count from the end.
- MySQL has `SUBSTRING_INDEX(s, '@', 1)`: "everything before the 1st `@`". PostgreSQL's closest is [[SPLIT_PART]].

## Works well with

[[LEFT and RIGHT]], [[POSITION, STRPOS and LOCATE]], [[SPLIT_PART]].
