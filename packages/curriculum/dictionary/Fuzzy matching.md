---
name: Fuzzy matching
group: Text
works_in: PostgreSQL only, with extensions. Not available in MySQL.
aliases: [LEVENSHTEIN, SIMILARITY, SOUNDEX, pg_trgm, fuzzystrmatch]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: How similar two texts are, to catch typos.
---

## What it does

- `LEVENSHTEIN(a, b)`: the number of single-letter edits (add, remove, change) to turn `a` into `b`. 0 = identical.
- `SIMILARITY(a, b)`: a score from 0 (nothing in common) to 1 (same), based on shared 3-letter chunks.

## MySQL vs PostgreSQL

- These live in PostgreSQL **extensions** that must be switched on first: `CREATE EXTENSION fuzzystrmatch;` (LEVENSHTEIN) and `CREATE EXTENSION pg_trgm;` (SIMILARITY). They're **not** switched on in the app's problems.
- MySQL has neither. Its closest is `SOUNDEX(s)`, which only compares how English words sound.

## Examples

These were run in the practice database, where both extensions are switched on:

<!-- run: pg -->
```sql
SELECT a, b, LEVENSHTEIN(a, b) AS edits, ROUND(SIMILARITY(a, b)::numeric, 2) AS score
FROM (VALUES ('Smith', 'Smyth'), ('Smith', 'Smith'), ('Smith', 'Jones')) AS pairs(a, b)
```

<!-- out -->
**PostgreSQL result:**

| a | b | edits | score |
|---|---|---|---|
| Smith | Smyth | 1 | 0.33 |
| Smith | Smith | 0 | 1.00 |
| Smith | Jones | 5 | 0.00 |

<!-- /out -->

## Works well with

Finding likely duplicates or typos: `WHERE LEVENSHTEIN(LOWER(a.name), LOWER(b.name)) <= 1` in a [[Self join]].
