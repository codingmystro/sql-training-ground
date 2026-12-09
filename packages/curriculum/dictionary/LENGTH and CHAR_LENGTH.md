---
name: LENGTH and CHAR_LENGTH
group: Text
works_in: MySQL, PostgreSQL (LENGTH means different things)
aliases: [LENGTH, CHAR_LENGTH, CHARACTER_LENGTH]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: How long a text is. In MySQL, LENGTH counts bytes, not letters.
---

## What it does

Counts how long a piece of text is.

## MySQL vs PostgreSQL

| | MySQL | PostgreSQL |
|---|---|---|
| `CHAR_LENGTH(s)` | letters | letters |
| `LENGTH(s)` | **bytes** | letters |

For plain English letters, bytes = letters. For letters like `ệ` or emoji, one letter can take 2–4 bytes, so MySQL's `LENGTH` is bigger:

<!-- run -->
```sql
SELECT LENGTH('Nguyễn') AS length_, CHAR_LENGTH('Nguyễn') AS char_length_
```

<!-- out -->
**MySQL result:**

| length_ | char_length_ |
|---|---|
| 8 | 6 |

**PostgreSQL result:**

| length_ | char_length_ |
|---|---|
| 6 | 6 |

<!-- /out -->

Use `CHAR_LENGTH` when you mean "how many letters". It means the same thing in both.

## NULLs and edge cases

- Spaces count. `CHAR_LENGTH('  ann SMITH ')` is 12, not 9.
- `CHAR_LENGTH(NULL)` is NULL, `CHAR_LENGTH('')` is 0.

## Examples

<!-- run -->
```sql
SELECT full_name, CHAR_LENGTH(full_name) AS raw, CHAR_LENGTH(TRIM(full_name)) AS trimmed
FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| full_name | raw | trimmed |
|---|---|---|
| `'  ann SMITH '` | 12 | 9 |
| Bo Tran | 7 | 7 |
| cy nguyen-le | 12 | 12 |

<!-- /out -->

## Works well with

[[TRIM, LTRIM and RTRIM|TRIM]], [[LEFT and RIGHT]], [[SUBSTRING]].
