---
name: REPLACE
group: Text
works_in: MySQL, PostgreSQL
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Swap every copy of one piece of text for another.
---

## What it does

`REPLACE(s, find, replace_with)` replaces **every** copy of `find` in `s`.

## Examples

Clean phone numbers: remove dashes and spaces:

<!-- run -->
```sql
SELECT phone, REPLACE(REPLACE(phone, '-', ''), ' ', '') AS digits_only
FROM contacts WHERE phone IS NOT NULL ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| phone | digits_only |
|---|---|
| 090-123-4567 | 0901234567 |
| 091 222 3333 | 0912223333 |

<!-- /out -->

## MySQL vs PostgreSQL

Both are **case sensitive** here (`REPLACE('Mail', 'mail', 'x')` changes nothing), even in MySQL.

<!-- run -->
```sql
SELECT REPLACE('Ann.Smith@Mail.com', 'mail', 'MAIL') AS result
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| result |
|---|
| Ann.Smith@Mail.com |

<!-- /out -->

## Works well with

[[Regular expressions]] (`REGEXP_REPLACE`) to replace a pattern, like "any non-digit", in one go.
