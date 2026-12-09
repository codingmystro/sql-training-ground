---
name: Arrays
group: Types and JSON
works_in: PostgreSQL only. MySQL has no array type (use JSON instead).
aliases: [ARRAY, ANY, UNNEST, ARRAY_AGG]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: A list of values stored in one cell (PostgreSQL).
---

## What it does

In PostgreSQL a column can hold a **list** of values, like `{kitchen,gift}`.

| You want | Write |
|---|---|
| item number 1 | `tags[1]` (counting starts at **1**, not 0) |
| does the list contain X? | `'gift' = ANY(tags)` |
| one row per item | `UNNEST(tags)` |
| build a list from rows | `ARRAY_AGG(col)` |

## Examples

Build a list per team, then read from it:

<!-- run: pg -->
```sql
WITH t AS (
  SELECT team, ARRAY_AGG(name ORDER BY name) AS members
  FROM players WHERE team IS NOT NULL GROUP BY team
)
SELECT team, members, members[1] AS first_member, 'Bo' = ANY(members) AS has_bo
FROM t ORDER BY team
```

<!-- out -->
**PostgreSQL result:**

| team | members | first_member | has_bo |
|---|---|---|---|
| Blue | {Di,Ed} | Di | f |
| Red | {Ann,Bo,Cy} | Ann | t |

<!-- /out -->

Back to one row per item:

<!-- run: pg -->
```sql
SELECT UNNEST(ARRAY['kitchen', 'gift']) AS tag
```

<!-- out -->
**PostgreSQL result:**

| tag |
|---|
| kitchen |
| gift |

<!-- /out -->

## MySQL vs PostgreSQL

MySQL has no arrays. Store lists as [[JSON]] instead, or better, as rows in a separate table.

## Common mistake

Counting from 0. PostgreSQL arrays start at 1, but JSON lists start at 0 (see [[JSON]]).
