---
name: UPPER, LOWER and INITCAP
group: Text
works_in: UPPER and LOWER in MySQL and PostgreSQL. INITCAP is PostgreSQL only.
aliases: [UPPER, LOWER, INITCAP, UCASE, LCASE]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Change text to upper case, lower case, or Title Case.
---

## What it does

- `UPPER(s)`: ALL CAPITALS.
- `LOWER(s)`: all small letters.
- `INITCAP(s)`: First Letter Of Each Word Capital (PostgreSQL only).

## Examples

<!-- run: pg -->
```sql
SELECT full_name, UPPER(full_name) AS up, LOWER(full_name) AS low, INITCAP(full_name) AS title
FROM contacts ORDER BY contact_id
```

<!-- out -->
**PostgreSQL result:**

| full_name | up | low | title |
|---|---|---|---|
| `'  ann SMITH '` | `'  ANN SMITH '` | `'  ann smith '` | `'  Ann Smith '` |
| Bo Tran | BO TRAN | bo tran | Bo Tran |
| cy nguyen-le | CY NGUYEN-LE | cy nguyen-le | Cy Nguyen-Le |

<!-- /out -->

INITCAP treats anything that isn't a letter or digit (like `-`) as the end of a word, so `nguyen-le` becomes `Nguyen-Le`.

## MySQL vs PostgreSQL

MySQL has no `INITCAP`. For one word you can build it: `CONCAT(UPPER(LEFT(s, 1)), LOWER(SUBSTRING(s, 2)))`.

<!-- run -->
```sql
SELECT name, CONCAT(UPPER(LEFT(name, 1)), LOWER(SUBSTRING(name, 2))) AS fixed
FROM (SELECT 'aNN' AS name) t
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | fixed |
|---|---|
| aNN | Ann |

<!-- /out -->

## Works well with

- Comparing text without caring about case: `LOWER(email) = LOWER('ANN.smith@mail.com')`.
- [[TRIM, LTRIM and RTRIM|TRIM]], to clean names before comparing.
- [[LIKE and ILIKE]].
