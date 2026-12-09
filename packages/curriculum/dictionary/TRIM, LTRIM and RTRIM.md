---
name: TRIM, LTRIM and RTRIM
group: Text
works_in: MySQL, PostgreSQL
aliases: [TRIM, LTRIM, RTRIM, BTRIM]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Remove spaces (or other characters) from the ends of a text.
---

## What it does

- `TRIM(s)`: removes spaces from **both** ends.
- `LTRIM(s)`: only the left (start).
- `RTRIM(s)`: only the right (end).

Spaces **in the middle** are not touched.

## Syntax

```sql
TRIM(s)
TRIM(BOTH 'x' FROM s)       -- remove a different character, both databases
TRIM(LEADING '0' FROM s)    -- only the start
TRIM(TRAILING '.' FROM s)   -- only the end
```

## Examples

<!-- run -->
```sql
SELECT CONCAT('[', full_name, ']') AS raw,
       CONCAT('[', TRIM(full_name), ']') AS trimmed,
       CONCAT('[', LTRIM(full_name), ']') AS left_only,
       CONCAT('[', RTRIM(full_name), ']') AS right_only
FROM contacts WHERE contact_id = 1
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| raw | trimmed | left_only | right_only |
|---|---|---|---|
| [  ann SMITH ] | [ann SMITH] | [ann SMITH ] | [  ann SMITH] |

<!-- /out -->

<!-- run -->
```sql
SELECT TRIM(LEADING '0' FROM '000123') AS no_zeros, TRIM(BOTH '-' FROM '--ab--') AS no_dashes
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| no_zeros | no_dashes |
|---|---|
| 123 | ab |

<!-- /out -->

## MySQL vs PostgreSQL

PostgreSQL's `LTRIM(s, 'chars')` and `RTRIM(s, 'chars')` take a second input listing characters to remove. MySQL's don't; use the `TRIM(LEADING … FROM …)` form, which works in both.

## Works well with

[[UPPER, LOWER and INITCAP]] to clean names, [[REPLACE]] to remove spaces in the middle.
