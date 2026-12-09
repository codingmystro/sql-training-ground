---
name: GROUP BY
group: Query building blocks
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Puts rows into groups so aggregates give one answer per group.
---

## What it does

`GROUP BY col` makes one group for each different value of `col`. Then [[COUNT]], [[SUM]], [[AVG]] and friends give one answer **per group**.

## Syntax

```sql
SELECT group_col, COUNT(*), SUM(x)
FROM table
GROUP BY group_col
```

## How it behaves

- The result has **one row per group**.
- Every column in `SELECT` must either be in `GROUP BY` or be inside an aggregate.
- All NULLs go into **one** group together.

## MySQL vs PostgreSQL

Both stop you from selecting a column that isn't grouped (MySQL does it because the app runs it with `ONLY_FULL_GROUP_BY` on):

<!-- run -->
```sql
SELECT team, name, COUNT(*) FROM players GROUP BY team
```

<!-- out -->
**MySQL result:**

Error: `Expression #2 of SELECT list is not in GROUP BY clause and contains nonaggregated column 'dict_demo.players.name' which is not functionally dependent on columns in GROUP BY clause; this is incompatible with sql_mode=only_full_group_by`

**PostgreSQL result:**

Error: `column "players.name" must appear in the GROUP BY clause or be used in an aggregate function`

<!-- /out -->

## Works well with

- [[HAVING]] to keep only some groups.
- [[ROLLUP and CUBE]] to add subtotal rows.

## Examples

<!-- run -->
```sql
SELECT team, COUNT(*) AS players, SUM(pts) AS total_pts
FROM players
GROUP BY team
ORDER BY team
```

<!-- out -->
**MySQL result:**

| team | players | total_pts |
|---|---|---|
| NULL | 1 | 60 |
| Blue | 2 | 80 |
| Red | 3 | 250 |

**PostgreSQL result:**

| team | players | total_pts |
|---|---|---|
| Blue | 2 | 80 |
| Red | 3 | 250 |
| NULL | 1 | 60 |

<!-- /out -->

Flo (no team) gets her own NULL group.

## Common mistake

Forgetting that groups only contain rows that exist. Team Green has no players, so it doesn't appear at all. To show it with 0, start from `teams` and use a [[LEFT JOIN]].
