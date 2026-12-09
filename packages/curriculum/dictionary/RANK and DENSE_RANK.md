---
name: RANK and DENSE_RANK
group: Window functions
works_in: MySQL 8.0+, PostgreSQL
aliases: [RANK, DENSE_RANK]
from: DataCamp Course 5
tags: [sql, sql-dictionary]
summary: Ranks rows; ties share a place. RANK skips numbers after a tie, DENSE_RANK doesn't.
---

## What it does

Both give a place number in the order you choose, and **ties get the same number**.

| Points | RANK | DENSE_RANK |
|---|---|---|
| 90 | 1 | 1 |
| 90 | 1 | 1 |
| 80 | **3** | **2** |

## Syntax

```sql
RANK()       OVER (PARTITION BY … ORDER BY …)
DENSE_RANK() OVER (PARTITION BY … ORDER BY …)
```

## Which one?

- "Top 3 **players**", where a tie may let 4 people in → `RANK() <= 3` or `DENSE_RANK() <= 3`, depending on the question.
- "Players with the top 3 **different scores**" → `DENSE_RANK() <= 3`.
- "Exactly one row per group" → [[ROW_NUMBER]].

## Examples

<!-- run -->
```sql
SELECT name, pts,
       RANK()       OVER (ORDER BY pts DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY pts DESC) AS dense_rnk
FROM players
WHERE pts IS NOT NULL
ORDER BY pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts | rnk | dense_rnk |
|---|---|---|---|
| Ann | 90 | 1 | 1 |
| Bo | 90 | 1 | 1 |
| Di | 80 | 3 | 2 |
| Cy | 70 | 4 | 3 |
| Flo | 60 | 5 | 4 |

<!-- /out -->

Players with the 2 highest different scores:

<!-- run -->
```sql
WITH r AS (
  SELECT name, pts, DENSE_RANK() OVER (ORDER BY pts DESC) AS dr
  FROM players WHERE pts IS NOT NULL
)
SELECT name, pts FROM r WHERE dr <= 2 ORDER BY pts DESC, name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | pts |
|---|---|
| Ann | 90 |
| Bo | 90 |
| Di | 80 |

<!-- /out -->

## NULLs and edge cases

NULLs get ranked too, and land first or last depending on the database (see [[ORDER BY]]). Filter them out or say `NULLS LAST`.
