---
name: SUM
group: Aggregate functions
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Adds up the values. Skips NULLs.
---

## What it does

Adds up all non-NULL values in the group.

## NULLs and edge cases

- NULLs are **skipped** (treated as "not there", not as 0).
- If every value is NULL, or there are no rows, the answer is **NULL**, not 0. Wrap it: `COALESCE(SUM(x), 0)`.

## MySQL vs PostgreSQL

- Summing whole numbers: MySQL gives a DECIMAL, PostgreSQL gives a bigint. The numbers are the same.

## Examples

<!-- run -->
```sql
SELECT status, SUM(amount) AS total, COUNT(*) AS orders
FROM orders GROUP BY status ORDER BY status
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| status | total | orders |
|---|---|---|
| cancelled | NULL | 1 |
| completed | 110.75 | 4 |
| pending | 60.00 | 1 |

<!-- /out -->

`cancelled` has one order, but its amount is NULL, so the sum is NULL.

## Works well with

- [[CASE]] for "conditional sums": `SUM(CASE WHEN … THEN amount ELSE 0 END)`.
- `SUM(…) OVER (ORDER BY …)` for running totals. See [[Window frames (ROWS and RANGE)]].

## Common mistake

Summing after a join that multiplied rows (fan-out). See [[INNER JOIN]].
