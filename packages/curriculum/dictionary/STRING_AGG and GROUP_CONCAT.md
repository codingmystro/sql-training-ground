---
name: STRING_AGG and GROUP_CONCAT
group: Aggregate functions
works_in: STRING_AGG is PostgreSQL only; MySQL uses GROUP_CONCAT instead.
aliases: [STRING_AGG, GROUP_CONCAT]
from: DataCamp Course 5, Course Path
tags: [sql, sql-dictionary]
summary: Glues the values of a group into one text, with a separator.
---

## What it does

Joins the values of a group into **one text**, with a separator between them.

## Syntax

```sql
-- PostgreSQL
STRING_AGG(text_value, ', ' ORDER BY text_value)
-- MySQL
GROUP_CONCAT(value ORDER BY value SEPARATOR ', ')
```

## Examples

<!-- run: pg -->
```sql
SELECT team, STRING_AGG(name, ', ' ORDER BY name) AS names
FROM players GROUP BY team ORDER BY team
```

<!-- out -->
**PostgreSQL result:**

| team | names |
|---|---|
| Blue | Di, Ed |
| Red | Ann, Bo, Cy |
| NULL | Flo |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT team, GROUP_CONCAT(name ORDER BY name SEPARATOR ', ') AS names
FROM players GROUP BY team ORDER BY team
```

<!-- out -->
**MySQL result:**

| team | names |
|---|---|
| NULL | Flo |
| Blue | Di, Ed |
| Red | Ann, Bo, Cy |

<!-- /out -->

## NULLs and edge cases

- NULL values are **skipped** in both. A group where every value is NULL gives NULL.
- Without `ORDER BY` inside the brackets, the order is not guaranteed.
- `DISTINCT` works in both: `STRING_AGG(DISTINCT x, ',')`, `GROUP_CONCAT(DISTINCT x)`.

## MySQL vs PostgreSQL

- **Numbers:** PostgreSQL's `STRING_AGG` only takes text. Cast first: `STRING_AGG(pts::text, ',')`. MySQL's `GROUP_CONCAT(pts)` just works.

<!-- run: pg -->
```sql
SELECT STRING_AGG(pts, ',') FROM players
```

<!-- out -->
**PostgreSQL result:**

Error: `function string_agg(integer, unknown) does not exist`

<!-- /out -->

- **Default separator:** MySQL uses `,` with no space if you leave out `SEPARATOR`. In PostgreSQL the separator is required.
- **Length limit (MySQL only):** GROUP_CONCAT cuts the result at 1024 characters by default (`group_concat_max_len`) and only gives a warning. Gluing the numbers 1 to 500 came back exactly 1024 characters long, with the warning *"Row 284 was cut by GROUP_CONCAT()"*.
