---
name: DISTINCT
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 1, Course 2
tags: [sql, sql-dictionary]
summary: Removes duplicate rows from the result.
---

## What it does

`SELECT DISTINCT` removes rows that are **exact copies** of another result row.

## Syntax

```sql
SELECT DISTINCT col1, col2 FROM table
COUNT(DISTINCT col)     -- count different values
```

## How it behaves

- It looks at **all the selected columns together**, not just the first one.
- Two NULLs count as the **same** value here, so you get one NULL row.

## NULLs and edge cases

`COUNT(DISTINCT col)` skips NULLs. See [[COUNT]].

## MySQL vs PostgreSQL

PostgreSQL also has `DISTINCT ON (col)`, which keeps the **first row per value** of `col`. MySQL doesn't have it; use [[ROW_NUMBER]] instead.

## Examples

<!-- run -->
```sql
SELECT DISTINCT team FROM players ORDER BY team
```

<!-- out -->
**MySQL result:**

| team |
|---|
| NULL |
| Blue |
| Red |

**PostgreSQL result:**

| team |
|---|
| Blue |
| Red |
| NULL |

<!-- /out -->

Notice NULL appears once. MySQL and PostgreSQL also sort it to different ends (see [[ORDER BY]]).

<!-- run -->
```sql
SELECT COUNT(team) AS teams_listed, COUNT(DISTINCT team) AS different_teams FROM players
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| teams_listed | different_teams |
|---|---|
| 5 | 2 |

<!-- /out -->

## Common mistake

Using `DISTINCT` to hide duplicates that a wrong [[INNER JOIN|JOIN]] created. Fix the join instead, or the totals you calculate later will still be wrong.
